import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  InvitationStatus,
  MemberRole,
  MemberStatus,
  SubscriptionStatus,
} from '@revisello/shared';
import { AuthenticatedUser } from '../../common/auth/current-user.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plansService: PlansService,
  ) {}

  async listForUser(userId: string) {
    const memberships = await this.prisma.organizationMember.findMany({
      where: {
        profileId: userId,
        status: MemberStatus.ACTIVE,
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            createdAt: true,
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    return memberships.map((membership) => ({
      ...membership.organization,
      role: membership.role,
      memberId: membership.id,
    }));
  }

  async create(user: AuthenticatedUser, dto: CreateOrganizationDto) {
    const baseSlug = dto.slug ? dto.slug.toLowerCase() : slugify(dto.name) || 'org';
    const existingSlug = await this.prisma.organization.findUnique({
      where: { slug: baseSlug },
      select: { id: true },
    });

    const slug = existingSlug ? `${baseSlug}-${randomBytes(3).toString('hex')}` : baseSlug;
    const freePlan = await this.plansService.ensureDefaultFreePlan();

    return this.prisma.$transaction(async (tx) => {
      await tx.profile.upsert({
        where: { id: user.id },
        update: { email: user.email },
        create: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
        },
      });

      const organization = await tx.organization.create({
        data: {
          name: dto.name.trim(),
          slug,
          logoUrl: dto.logoUrl,
          members: {
            create: {
              profileId: user.id,
              role: MemberRole.OWNER,
              status: MemberStatus.ACTIVE,
            },
          },
          subscription: {
            create: {
              planId: freePlan.id,
              status: SubscriptionStatus.ACTIVE,
              externalProvider: 'MANUAL',
            },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: organization.id,
          actorProfileId: user.id,
          action: 'ORGANIZATION_CREATED',
          entityType: 'ORGANIZATION',
          entityId: organization.id,
          metadata: { name: organization.name, slug: organization.slug },
        },
      });

      return {
        ...organization,
        storageUsedBytes: Number(organization.storageUsedBytes),
        role: MemberRole.OWNER,
      };
    });
  }

  async getCurrent(organizationId: string) {
    const [organization, subscription] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
      }),
      this.plansService.getOrganizationSubscriptionAndUsage(organizationId),
    ]);

    if (!organization) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organização não encontrada.',
      });
    }

    return {
      ...organization,
      storageUsedBytes: Number(organization.storageUsedBytes),
      subscription,
    };
  }

  async updateCurrent(organizationId: string, actorId: string, dto: UpdateOrganizationDto) {
    const updated = await this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl } : {}),
        ...(dto.settings !== undefined
          ? { settings: dto.settings as Prisma.InputJsonValue }
          : {}),
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'ORGANIZATION_UPDATED',
        entityType: 'ORGANIZATION',
        entityId: organizationId,
        metadata: { updatedFields: Object.keys(dto) },
      },
    });

    return {
      ...updated,
      storageUsedBytes: Number(updated.storageUsedBytes),
    };
  }

  async listMembers(organizationId: string) {
    return this.prisma.organizationMember.findMany({
      where: {
        organizationId,
        status: MemberStatus.ACTIVE,
      },
      include: {
        profile: {
          select: {
            id: true,
            email: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });
  }

  async updateMemberRole(
    organizationId: string,
    actorId: string,
    actorRole: MemberRole,
    memberId: string,
    dto: UpdateMemberRoleDto,
  ) {
    const member = await this.prisma.organizationMember.findFirst({
      where: {
        id: memberId,
        organizationId,
        status: MemberStatus.ACTIVE,
      },
    });

    if (!member) {
      throw new NotFoundException({
        code: 'MEMBER_NOT_FOUND',
        message: 'Membro não encontrado nesta organização.',
      });
    }

    const involvesOwner = member.role === MemberRole.OWNER || dto.role === MemberRole.OWNER;
    if (involvesOwner && actorRole !== MemberRole.OWNER) {
      throw new ForbiddenException({
        code: 'ONLY_OWNER_CAN_MANAGE_OWNERS',
        message: 'Apenas proprietários (OWNER) podem promover ou alterar outro proprietário.',
      });
    }

    if (member.role === MemberRole.OWNER && dto.role !== MemberRole.OWNER) {
      const ownersCount = await this.prisma.organizationMember.count({
        where: {
          organizationId,
          role: MemberRole.OWNER,
          status: MemberStatus.ACTIVE,
        },
      });
      if (ownersCount <= 1) {
        throw new BadRequestException({
          code: 'LAST_OWNER_REQUIRED',
          message: 'A organização deve manter pelo menos um proprietário (OWNER) ativo.',
        });
      }
    }

    const updated = await this.prisma.organizationMember.update({
      where: { id: member.id },
      data: { role: dto.role },
      include: {
        profile: {
          select: { id: true, email: true, fullName: true, avatarUrl: true },
        },
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'MEMBER_ROLE_UPDATED',
        entityType: 'ORGANIZATION_MEMBER',
        entityId: member.id,
        metadata: { fromRole: member.role, toRole: dto.role },
      },
    });

    return updated;
  }

  async removeMember(
    organizationId: string,
    actorId: string,
    actorRole: MemberRole,
    memberId: string,
  ) {
    const member = await this.prisma.organizationMember.findFirst({
      where: {
        id: memberId,
        organizationId,
        status: MemberStatus.ACTIVE,
      },
    });

    if (!member) {
      throw new NotFoundException({
        code: 'MEMBER_NOT_FOUND',
        message: 'Membro não encontrado nesta organização.',
      });
    }

    if (member.role === MemberRole.OWNER && actorRole !== MemberRole.OWNER) {
      throw new ForbiddenException({
        code: 'ONLY_OWNER_CAN_REMOVE_OWNER',
        message: 'Apenas um proprietário (OWNER) pode remover outro proprietário.',
      });
    }

    if (member.role === MemberRole.OWNER) {
      const ownersCount = await this.prisma.organizationMember.count({
        where: {
          organizationId,
          role: MemberRole.OWNER,
          status: MemberStatus.ACTIVE,
        },
      });
      if (ownersCount <= 1) {
        throw new BadRequestException({
          code: 'LAST_OWNER_REQUIRED',
          message: 'Não é possível remover o único proprietário (OWNER) da organização.',
        });
      }
    }

    await this.prisma.organizationMember.delete({
      where: { id: member.id },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'MEMBER_REMOVED',
        entityType: 'ORGANIZATION_MEMBER',
        entityId: member.id,
        metadata: { removedProfileId: member.profileId, role: member.role },
      },
    });

    return { removed: true };
  }

  async listInvitations(organizationId: string) {
    return this.prisma.invitation.findMany({
      where: { organizationId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        acceptedAt: true,
        createdAt: true,
        invitedBy: {
          select: { id: true, fullName: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createInvitation(
    organizationId: string,
    actorId: string,
    actorRole: MemberRole,
    dto: CreateInvitationDto,
  ) {
    const normalizedEmail = dto.email.trim().toLowerCase();

    if (dto.role === MemberRole.OWNER && actorRole !== MemberRole.OWNER) {
      throw new ForbiddenException({
        code: 'ONLY_OWNER_CAN_INVITE_OWNER',
        message: 'Apenas um proprietário (OWNER) pode convidar outro proprietário.',
      });
    }

    await this.plansService.assertCanAddMember(organizationId);

    const existingMember = await this.prisma.organizationMember.findFirst({
      where: {
        organizationId,
        status: MemberStatus.ACTIVE,
        profile: { email: normalizedEmail },
      },
      select: { id: true },
    });

    if (existingMember) {
      throw new ConflictException({
        code: 'ALREADY_A_MEMBER',
        message: 'Este e-mail já pertence a um membro ativo desta organização.',
      });
    }

    const existingInvite = await this.prisma.invitation.findFirst({
      where: {
        organizationId,
        email: normalizedEmail,
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });

    if (existingInvite) {
      throw new ConflictException({
        code: 'INVITATION_ALREADY_PENDING',
        message: 'Já existe um convite pendente para este e-mail nesta organização.',
      });
    }

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresInDays = dto.expiresInDays ?? 7;
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.invitation.create({
      data: {
        organizationId,
        email: normalizedEmail,
        role: dto.role,
        tokenHash,
        invitedById: actorId,
        expiresAt,
      },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'INVITATION_CREATED',
        entityType: 'INVITATION',
        entityId: invitation.id,
        metadata: { email: normalizedEmail, role: dto.role },
      },
    });

    return {
      ...invitation,
      inviteToken: rawToken,
    };
  }

  async revokeInvitation(organizationId: string, actorId: string, invitationId: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: {
        id: invitationId,
        organizationId,
      },
    });

    if (!invitation) {
      throw new NotFoundException({
        code: 'INVITATION_NOT_FOUND',
        message: 'Convite não encontrado nesta organização.',
      });
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException({
        code: 'INVITATION_NOT_PENDING',
        message: 'Apenas convites pendentes podem ser revogados.',
      });
    }

    await this.prisma.invitation.update({
      where: { id: invitation.id },
      data: { status: InvitationStatus.REVOKED },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'INVITATION_REVOKED',
        entityType: 'INVITATION',
        entityId: invitation.id,
        metadata: { email: invitation.email },
      },
    });

    return { revoked: true };
  }

  async acceptInvitation(user: AuthenticatedUser, rawToken: string) {
    const tokenHash = hashToken(rawToken.trim());

    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash },
      include: {
        organization: {
          select: { id: true, name: true, slug: true },
        },
      },
    });

    if (!invitation || invitation.status !== InvitationStatus.PENDING) {
      throw new NotFoundException({
        code: 'INVITATION_INVALID',
        message: 'Convite inválido, revogado ou já utilizado.',
      });
    }

    if (invitation.expiresAt <= new Date()) {
      await this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException({
        code: 'INVITATION_EXPIRED',
        message: 'Este convite expirou. Solicite um novo ao administrador.',
      });
    }

    if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new ForbiddenException({
        code: 'INVITATION_EMAIL_MISMATCH',
        message: 'Este convite foi enviado para outro endereço de e-mail.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.profile.upsert({
        where: { id: user.id },
        update: { email: user.email },
        create: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
        },
      });

      const membership = await tx.organizationMember.upsert({
        where: {
          organizationId_profileId: {
            organizationId: invitation.organizationId,
            profileId: user.id,
          },
        },
        update: {
          role: invitation.role,
          status: MemberStatus.ACTIVE,
        },
        create: {
          organizationId: invitation.organizationId,
          profileId: user.id,
          role: invitation.role,
          status: MemberStatus.ACTIVE,
        },
      });

      await tx.invitation.update({
        where: { id: invitation.id },
        data: {
          status: InvitationStatus.ACCEPTED,
          acceptedAt: new Date(),
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: invitation.organizationId,
          actorProfileId: user.id,
          action: 'INVITATION_ACCEPTED',
          entityType: 'INVITATION',
          entityId: invitation.id,
          metadata: { role: invitation.role },
        },
      });

      return {
        organization: invitation.organization,
        membership: {
          id: membership.id,
          role: membership.role,
          status: membership.status,
        },
      };
    });
  }
}
