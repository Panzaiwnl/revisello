import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContentPlanStatus } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateContentPlanDto, UpdateContentPlanDto } from './dto/content-plan.dto';

@Injectable()
export class ContentPlansService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    organizationId: string,
    filters: { clientId?: string; status?: ContentPlanStatus },
  ) {
    return this.prisma.contentPlan.findMany({
      where: {
        organizationId,
        ...(filters.clientId ? { clientId: filters.clientId } : {}),
        ...(filters.status ? { status: filters.status } : {}),
      },
      include: {
        client: {
          select: { id: true, name: true, logoUrl: true },
        },
        _count: {
          select: { contents: true },
        },
      },
      orderBy: { startDate: 'desc' },
    });
  }

  async findById(organizationId: string, planId: string) {
    const plan = await this.prisma.contentPlan.findFirst({
      where: { id: planId, organizationId },
      include: {
        client: { select: { id: true, name: true, logoUrl: true } },
        contents: {
          orderBy: { scheduledAt: 'asc' },
          select: {
            id: true,
            title: true,
            type: true,
            platform: true,
            approvalStatus: true,
            publicationStatus: true,
            scheduledAt: true,
          },
        },
      },
    });

    if (!plan) {
      throw new NotFoundException({
        code: 'CONTENT_PLAN_NOT_FOUND',
        message: 'Planejamento editorial não encontrado nesta organização.',
      });
    }

    return plan;
  }

  async create(organizationId: string, actorId: string, dto: CreateContentPlanDto) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    if (endDate < startDate) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'A data final deve ser igual ou posterior à data inicial.',
      });
    }

    const client = await this.prisma.client.findFirst({
      where: { id: dto.clientId, organizationId },
      select: { id: true },
    });

    if (!client) {
      throw new NotFoundException({
        code: 'CLIENT_NOT_FOUND',
        message: 'Cliente não encontrado nesta organização.',
      });
    }

    const plan = await this.prisma.contentPlan.create({
      data: {
        organizationId,
        clientId: client.id,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        startDate,
        endDate,
        status: dto.status ?? ContentPlanStatus.ACTIVE,
        createdById: actorId,
      },
      include: {
        client: { select: { id: true, name: true, logoUrl: true } },
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'CONTENT_PLAN_CREATED',
        entityType: 'CONTENT_PLAN',
        entityId: plan.id,
        metadata: { title: plan.title, clientId: plan.clientId },
      },
    });

    return plan;
  }

  async update(
    organizationId: string,
    actorId: string,
    planId: string,
    dto: UpdateContentPlanDto,
  ) {
    const existing = await this.prisma.contentPlan.findFirst({
      where: { id: planId, organizationId },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'CONTENT_PLAN_NOT_FOUND',
        message: 'Planejamento editorial não encontrado nesta organização.',
      });
    }

    const nextStart = dto.startDate ? new Date(dto.startDate) : existing.startDate;
    const nextEnd = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    if (nextEnd < nextStart) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'A data final deve ser igual ou posterior à data inicial.',
      });
    }

    const updated = await this.prisma.contentPlan.update({
      where: { id: existing.id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.startDate !== undefined ? { startDate: nextStart } : {}),
        ...(dto.endDate !== undefined ? { endDate: nextEnd } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'CONTENT_PLAN_UPDATED',
        entityType: 'CONTENT_PLAN',
        entityId: updated.id,
        metadata: { updatedFields: Object.keys(dto) },
      },
    });

    return updated;
  }

  async remove(organizationId: string, actorId: string, planId: string) {
    const existing = await this.prisma.contentPlan.findFirst({
      where: { id: planId, organizationId },
      select: { id: true, title: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'CONTENT_PLAN_NOT_FOUND',
        message: 'Planejamento editorial não encontrado nesta organização.',
      });
    }

    await this.prisma.contentPlan.delete({ where: { id: existing.id } });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'CONTENT_PLAN_DELETED',
        entityType: 'CONTENT_PLAN',
        entityId: existing.id,
        metadata: { title: existing.title },
      },
    });

    return { deleted: true };
  }
}
