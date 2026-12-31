import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApprovalStatus, ClientStatus } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { CreateClientDto } from './dto/create-client.dto';
import { ListClientsQueryDto } from './dto/list-clients-query.dto';
import { UpdateClientDto } from './dto/update-client.dto';

@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plansService: PlansService,
  ) {}

  async list(organizationId: string, query: ListClientsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const statusFilter = query.status ?? ClientStatus.ACTIVE;

    const where: Prisma.ClientWhereInput = {
      organizationId,
      ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { name: { contains: query.search.trim(), mode: 'insensitive' } },
              { companyName: { contains: query.search.trim(), mode: 'insensitive' } },
              { email: { contains: query.search.trim(), mode: 'insensitive' } },
              { segment: { contains: query.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.client.findMany({
        where,
        include: {
          _count: {
            select: {
              contentPlans: true,
              contents: true,
              mediaAssets: true,
            },
          },
        },
        orderBy: [{ status: 'asc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.client.count({ where }),
    ]);

    return {
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findById(organizationId: string, clientId: string) {
    const client = await this.prisma.client.findFirst({
      where: {
        id: clientId,
        organizationId,
      },
      include: {
        _count: {
          select: {
            contentPlans: true,
            contents: true,
            mediaAssets: true,
          },
        },
        contentPlans: {
          orderBy: { startDate: 'desc' },
          take: 5,
          select: {
            id: true,
            title: true,
            startDate: true,
            endDate: true,
            status: true,
          },
        },
        contents: {
          orderBy: { updatedAt: 'desc' },
          take: 10,
          select: {
            id: true,
            title: true,
            type: true,
            platform: true,
            approvalStatus: true,
            scheduledAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!client) {
      throw new NotFoundException({
        code: 'CLIENT_NOT_FOUND',
        message: 'Cliente não encontrado nesta organização.',
      });
    }

    const pendingApprovalsCount = await this.prisma.content.count({
      where: {
        organizationId,
        clientId: client.id,
        approvalStatus: ApprovalStatus.AWAITING_APPROVAL,
      },
    });

    return {
      ...client,
      stats: {
        contentPlans: client._count.contentPlans,
        contents: client._count.contents,
        mediaAssets: client._count.mediaAssets,
        pendingApprovals: pendingApprovalsCount,
      },
    };
  }

  async create(organizationId: string, actorId: string, dto: CreateClientDto) {
    await this.plansService.assertCanAddClient(organizationId);

    const client = await this.prisma.client.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        companyName: dto.companyName?.trim() || null,
        logoUrl: dto.logoUrl || null,
        email: dto.email?.trim().toLowerCase() || null,
        phone: dto.phone?.trim() || null,
        segment: dto.segment?.trim() || null,
        socialLinks: (dto.socialLinks ?? {}) as Prisma.InputJsonValue,
        brandIdentity: (dto.brandIdentity ?? {}) as Prisma.InputJsonValue,
        notes: dto.notes?.trim() || null,
        status: ClientStatus.ACTIVE,
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'CLIENT_CREATED',
        entityType: 'CLIENT',
        entityId: client.id,
        metadata: { name: client.name },
      },
    });

    return client;
  }

  async update(organizationId: string, actorId: string, clientId: string, dto: UpdateClientDto) {
    const existing = await this.prisma.client.findFirst({
      where: {
        id: clientId,
        organizationId,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'CLIENT_NOT_FOUND',
        message: 'Cliente não encontrado nesta organização.',
      });
    }

    const updated = await this.prisma.client.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.companyName !== undefined ? { companyName: dto.companyName.trim() || null } : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl || null } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() || null } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.segment !== undefined ? { segment: dto.segment.trim() || null } : {}),
        ...(dto.socialLinks !== undefined
          ? { socialLinks: dto.socialLinks as Prisma.InputJsonValue }
          : {}),
        ...(dto.brandIdentity !== undefined
          ? { brandIdentity: dto.brandIdentity as Prisma.InputJsonValue }
          : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'CLIENT_UPDATED',
        entityType: 'CLIENT',
        entityId: updated.id,
        metadata: { updatedFields: Object.keys(dto) },
      },
    });

    return updated;
  }

  async archive(organizationId: string, actorId: string, clientId: string) {
    const client = await this.prisma.client.findFirst({
      where: {
        id: clientId,
        organizationId,
      },
    });

    if (!client) {
      throw new NotFoundException({
        code: 'CLIENT_NOT_FOUND',
        message: 'Cliente não encontrado nesta organização.',
      });
    }

    if (client.status === ClientStatus.ARCHIVED) {
      throw new BadRequestException({
        code: 'CLIENT_ALREADY_ARCHIVED',
        message: 'Este cliente já está arquivado.',
      });
    }

    const updated = await this.prisma.client.update({
      where: { id: client.id },
      data: {
        status: ClientStatus.ARCHIVED,
        archivedAt: new Date(),
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'CLIENT_ARCHIVED',
        entityType: 'CLIENT',
        entityId: updated.id,
        metadata: { name: updated.name },
      },
    });

    return updated;
  }

  async restore(organizationId: string, actorId: string, clientId: string) {
    const client = await this.prisma.client.findFirst({
      where: {
        id: clientId,
        organizationId,
      },
    });

    if (!client) {
      throw new NotFoundException({
        code: 'CLIENT_NOT_FOUND',
        message: 'Cliente não encontrado nesta organização.',
      });
    }

    if (client.status === ClientStatus.ACTIVE) {
      throw new BadRequestException({
        code: 'CLIENT_ALREADY_ACTIVE',
        message: 'Este cliente já está ativo.',
      });
    }

    await this.plansService.assertCanAddClient(organizationId);

    const updated = await this.prisma.client.update({
      where: { id: client.id },
      data: {
        status: ClientStatus.ACTIVE,
        archivedAt: null,
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'CLIENT_RESTORED',
        entityType: 'CLIENT',
        entityId: updated.id,
        metadata: { name: updated.name },
      },
    });

    return updated;
  }
}
