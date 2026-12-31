import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ApprovalRequestStatus,
  ApprovalStatus,
  canTransitionApprovalStatus,
  MediaAssetStatus,
  NotificationType,
  ShareLinkScope,
} from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateShareLinkDto,
  ListApprovalsQueryDto,
  SendForApprovalDto,
} from './dto/approval.dto';

export function hashShareToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class ApprovalsService {
  constructor(private readonly prisma: PrismaService) {}

  async listApprovalRequests(organizationId: string, query: ListApprovalsQueryDto) {
    const now = new Date();
    const where: Prisma.ApprovalRequestWhereInput = {
      organizationId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.clientId ? { content: { clientId: query.clientId } } : {}),
      ...(query.overdueOnly
        ? {
            status: ApprovalRequestStatus.PENDING,
            OR: [{ dueAt: { lt: now } }, { content: { scheduledAt: { lt: now } } }],
          }
        : {}),
    };

    return this.prisma.approvalRequest.findMany({
      where,
      include: {
        content: {
          select: {
            id: true,
            title: true,
            type: true,
            platform: true,
            approvalStatus: true,
            scheduledAt: true,
            client: { select: { id: true, name: true } },
          },
        },
        contentVersion: {
          select: { id: true, versionNumber: true },
        },
        requestedBy: {
          select: { id: true, fullName: true },
        },
        decisions: {
          orderBy: { decidedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 100,
    });
  }

  async sendForApproval(
    organizationId: string,
    actorId: string,
    contentId: string,
    dto: SendForApprovalDto,
  ) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          include: {
            mediaAssets: {
              where: { status: MediaAssetStatus.READY },
              select: { id: true },
            },
          },
        },
      },
    });

    if (!content) {
      throw new NotFoundException({
        code: 'CONTENT_NOT_FOUND',
        message: 'Conteúdo não encontrado nesta organização.',
      });
    }

    const currentVersion = content.versions[0];
    if (!currentVersion) {
      throw new BadRequestException({
        code: 'MISSING_CONTENT_VERSION',
        message: 'Conteúdo não possui versão ativa.',
      });
    }

    const from = content.approvalStatus as ApprovalStatus;
    if (
      from !== ApprovalStatus.AWAITING_APPROVAL &&
      !canTransitionApprovalStatus(from, ApprovalStatus.AWAITING_APPROVAL)
    ) {
      throw new UnprocessableEntityException({
        code: 'INVALID_STATUS_TRANSITION',
        message: `Não é possível enviar para aprovação a partir do status ${from}.`,
      });
    }

    const hasText = Boolean(currentVersion.caption?.trim() || currentVersion.description?.trim());
    const hasMedia = currentVersion.mediaAssets.length > 0;
    if (!hasText && !hasMedia) {
      throw new BadRequestException({
        code: 'EMPTY_CONTENT_FOR_APPROVAL',
        message: 'Adicione texto ou mídia antes de enviar o conteúdo para aprovação.',
      });
    }

    const shouldCreateLink = dto.createShareLink ?? true;
    const rawToken = shouldCreateLink ? randomBytes(32).toString('base64url') : null;
    const expiresInDays = dto.expiresInDays ?? 7;

    return this.prisma.$transaction(async (tx) => {
      await tx.contentVersion.update({
        where: { id: currentVersion.id },
        data: { isLocked: true },
      });

      await tx.approvalRequest.updateMany({
        where: {
          organizationId,
          contentId: content.id,
          status: ApprovalRequestStatus.PENDING,
        },
        data: { status: ApprovalRequestStatus.SUPERSEDED },
      });

      const approvalRequest = await tx.approvalRequest.create({
        data: {
          organizationId,
          contentId: content.id,
          contentVersionId: currentVersion.id,
          requestedById: actorId,
          status: ApprovalRequestStatus.PENDING,
          dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        },
      });

      await tx.content.update({
        where: { id: content.id },
        data: { approvalStatus: ApprovalStatus.AWAITING_APPROVAL },
      });

      let shareLink: { id: string; expiresAt: Date; label: string | null } | null = null;
      if (rawToken) {
        shareLink = await tx.shareLink.create({
          data: {
            organizationId,
            clientId: content.clientId,
            scope: ShareLinkScope.CONTENT,
            contentId: content.id,
            tokenHash: hashShareToken(rawToken),
            label: dto.shareLinkLabel?.trim() || `Aprovação: ${content.title}`,
            createdById: actorId,
            expiresAt: new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000),
          },
          select: { id: true, expiresAt: true, label: true },
        });
      }

      if (content.assigneeId && content.assigneeId !== actorId) {
        await tx.notification.create({
          data: {
            organizationId,
            recipientId: content.assigneeId,
            type: NotificationType.CONTENT_SENT_FOR_APPROVAL,
            title: 'Conteúdo enviado para aprovação',
            message: `"${content.title}" (v${currentVersion.versionNumber}) foi enviado para aprovação do cliente.`,
            entityType: 'CONTENT',
            entityId: content.id,
          },
        });
      }

      await tx.activityLog.create({
        data: {
          organizationId,
          actorProfileId: actorId,
          action: 'CONTENT_SENT_FOR_APPROVAL',
          entityType: 'CONTENT',
          entityId: content.id,
          contentVersionId: currentVersion.id,
          metadata: {
            approvalRequestId: approvalRequest.id,
            versionNumber: currentVersion.versionNumber,
            shareLinkId: shareLink?.id ?? null,
          },
        },
      });

      return {
        approvalRequest,
        shareLink,
        shareToken: rawToken,
      };
    });
  }

  async listShareLinks(
    organizationId: string,
    filters: { clientId?: string; contentId?: string },
  ) {
    return this.prisma.shareLink.findMany({
      where: {
        organizationId,
        ...(filters.clientId ? { clientId: filters.clientId } : {}),
        ...(filters.contentId ? { contentId: filters.contentId } : {}),
      },
      select: {
        id: true,
        scope: true,
        clientId: true,
        contentId: true,
        contentPlanId: true,
        label: true,
        expiresAt: true,
        revokedAt: true,
        lastAccessedAt: true,
        accessCount: true,
        createdAt: true,
        client: { select: { id: true, name: true } },
        content: { select: { id: true, title: true } },
        contentPlan: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createShareLink(organizationId: string, actorId: string, dto: CreateShareLinkDto) {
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

    if (dto.scope === ShareLinkScope.CONTENT) {
      if (!dto.contentId) {
        throw new BadRequestException({
          code: 'CONTENT_ID_REQUIRED',
          message: 'Informe contentId para link de escopo CONTENT.',
        });
      }
      const content = await this.prisma.content.findFirst({
        where: { id: dto.contentId, organizationId, clientId: client.id },
        select: { id: true },
      });
      if (!content) {
        throw new NotFoundException({
          code: 'CONTENT_NOT_FOUND',
          message: 'Conteúdo não encontrado para este cliente nesta organização.',
        });
      }
    } else if (dto.scope === ShareLinkScope.CONTENT_PLAN) {
      if (!dto.contentPlanId) {
        throw new BadRequestException({
          code: 'CONTENT_PLAN_ID_REQUIRED',
          message: 'Informe contentPlanId para link de escopo CONTENT_PLAN.',
        });
      }
      const plan = await this.prisma.contentPlan.findFirst({
        where: { id: dto.contentPlanId, organizationId, clientId: client.id },
        select: { id: true },
      });
      if (!plan) {
        throw new NotFoundException({
          code: 'CONTENT_PLAN_NOT_FOUND',
          message: 'Planejamento editorial não encontrado para este cliente.',
        });
      }
    }

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = hashShareToken(rawToken);
    const expiresInDays = dto.expiresInDays ?? 7;

    const shareLink = await this.prisma.shareLink.create({
      data: {
        organizationId,
        clientId: client.id,
        scope: dto.scope,
        contentId: dto.scope === ShareLinkScope.CONTENT ? dto.contentId : null,
        contentPlanId: dto.scope === ShareLinkScope.CONTENT_PLAN ? dto.contentPlanId : null,
        tokenHash,
        label: dto.label?.trim() || null,
        createdById: actorId,
        expiresAt: new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000),
      },
      select: {
        id: true,
        scope: true,
        clientId: true,
        contentId: true,
        contentPlanId: true,
        label: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'SHARE_LINK_CREATED',
        entityType: 'SHARE_LINK',
        entityId: shareLink.id,
        metadata: { scope: dto.scope, clientId: client.id },
      },
    });

    return {
      ...shareLink,
      shareToken: rawToken,
    };
  }

  async revokeShareLink(organizationId: string, actorId: string, shareLinkId: string) {
    const shareLink = await this.prisma.shareLink.findFirst({
      where: { id: shareLinkId, organizationId },
    });

    if (!shareLink) {
      throw new NotFoundException({
        code: 'SHARE_LINK_NOT_FOUND',
        message: 'Link de aprovação não encontrado nesta organização.',
      });
    }

    if (shareLink.revokedAt) {
      return { revoked: true };
    }

    await this.prisma.shareLink.update({
      where: { id: shareLink.id },
      data: { revokedAt: new Date() },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'SHARE_LINK_REVOKED',
        entityType: 'SHARE_LINK',
        entityId: shareLink.id,
        metadata: { clientId: shareLink.clientId },
      },
    });

    return { revoked: true };
  }
}
