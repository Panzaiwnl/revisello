import { Injectable } from '@nestjs/common';
import { InvitationStatus, MemberStatus } from '@revisello/shared';
import { AuthenticatedUser } from '../../common/auth/current-user.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(user: AuthenticatedUser) {
    const profile = await this.prisma.profile.upsert({
      where: { id: user.id },
      update: {
        email: user.email,
      },
      create: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
      },
    });

    const memberships = await this.prisma.organizationMember.findMany({
      where: {
        profileId: profile.id,
        status: MemberStatus.ACTIVE,
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    const pendingInvitations = await this.prisma.invitation.findMany({
      where: {
        email: profile.email,
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        role: true,
        expiresAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      profile,
      organizations: memberships.map((membership) => ({
        id: membership.organization.id,
        name: membership.organization.name,
        slug: membership.organization.slug,
        logoUrl: membership.organization.logoUrl,
        role: membership.role,
        memberId: membership.id,
      })),
      pendingInvitations,
    };
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    return this.prisma.profile.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
        ...(dto.locale !== undefined ? { locale: dto.locale } : {}),
      },
    });
  }
}
