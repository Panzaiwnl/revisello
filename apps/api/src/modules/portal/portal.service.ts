import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalDecisionType,
  ApprovalRequestStatus,
  ApprovalStatus,
  CommentType,
  MediaAssetStatus,
  NotificationType,
  ShareLinkScope,
} from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { hashShareToken } from '../approvals/approvals.service';
import { StorageService } from '../media/storage.service';
import {
  PortalApproveDto,
  PortalCommentDto,
  PortalRequestChangesDto,
} from './dto/portal.dto';

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  private async resolveActiveShareLink(rawToken: string) {
    const tokenHash = hashShareToken(rawToken.trim());

    const shareLink = await this.prisma.shareLink.findUnique({
      where: { tokenHash },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            companyName: true,
            logoUrl: true,
            brandIdentity: true,
          },
        },
        contentPlan: {
          select: {
            id: true,
            title: true,
            startDate: true,
            endDate: true,
          },
        },
      },
    });

    if (!shareLink) {
      throw new NotFoundException({
        code: 'SHARE_LINK_NOT_FOUND',
        message: 'Link de aprovação inválido ou inexistente.',
      });
    }

    if (shareLink.revokedAt) {
      throw new GoneException({
        code: 'SHARE_LINK_REVOKED',
        message: 'Este link de aprovação foi revogado pela equipe.',
      });
    }

    if (shareLink.expiresAt <= new Date()) {
      throw new GoneException({
        code: 'SHARE_LINK_EXPIRED',
        message: 'Este link de aprovação expirou. Solicite um novo link à equipe.',
      });
    }

    return shareLink;
  }

  private async assertContentInScope(
    shareLink: {
      organizationId: string;
      clientId: string;
      scope: string;
      contentId: string | null;
      contentPlanId: string | null;
    },
    contentId: string,
  ) {
    if (shareLink.scope === ShareLinkScope.CONTENT && shareLink.contentId !== contentId) {
      throw new ForbiddenException({
        code: 'CONTENT_OUT_OF_SHARE_SCOPE',
        message: 'Este conteúdo não faz parte do link compartilhado.',
      });
    }

    const content = await this.prisma.content.findFirst({
      where: {
        id: contentId,
        organizationId: shareLink.organizationId,
        clientId: shareLink.clientId,
        ...(shareLink.scope === ShareLinkScope.CONTENT_PLAN && shareLink.contentPlanId
          ? { contentPlanId: shareLink.contentPlanId }
          : {}),
      },
    });

    if (!content) {
      throw new ForbiddenException({
        code: 'CONTENT_OUT_OF_SHARE_SCOPE',
        message: 'Este conteúdo não faz parte do link compartilhado.',
      });
    }

    return content;
  }

  async getPortalData(rawToken: string) {
    const shareLink = await this.resolveActiveShareLink(rawToken);

    await this.prisma.shareLink.update({
      where: { id: shareLink.id },
      data: {
        lastAccessedAt: new Date(),
        accessCount: { increment: 1 },
      },
    });

    const contents = await this.prisma.content.findMany({
      where: {
        organizationId: shareLink.organizationId,
        clientId: shareLink.clientId,
        ...(shareLink.scope === ShareLinkScope.CONTENT && shareLink.contentId
          ? { id: shareLink.contentId }
          : {}),
        ...(shareLink.scope === ShareLinkScope.CONTENT_PLAN && shareLink.contentPlanId
          ? { contentPlanId: shareLink.contentPlanId }
          : {}),
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: {
            mediaAssets: {
              where: { status: MediaAssetStatus.READY },
              orderBy: { sortOrder: 'asc' },
            },
            approvalDecisions: {
              orderBy: { decidedAt: 'desc' },
              select: {
                id: true,
                decision: true,
                feedback: true,
                approverName: true,
                decidedAt: true,
              },
            },
          },
        },
        // Segurança: jamais expor comentários INTERNAL no portal externo
        comments: {
          where: {
            type: { not: CommentType.INTERNAL },
          },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            contentVersionId: true,
            type: true,
            body: true,
            externalAuthorName: true,
            authorProfile: {
              select: { fullName: true },
            },
            createdAt: true,
          },
        },
      },
      orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'asc' }],
    });

    const sanitizedContents = await Promise.all(
      contents.map(async (content) => ({
        id: content.id,
        title: content.title,
        type: content.type,
        platform: content.platform,
        approvalStatus: content.approvalStatus,
        scheduledAt: content.scheduledAt,
        currentVersionId: content.currentVersionId,
        currentVersionNumber: content.currentVersionNumber,
        versions: await Promise.all(
          content.versions.map(async (version) => ({
            id: version.id,
            versionNumber: version.versionNumber,
            description: version.description,
            caption: version.caption,
            hashtags: version.hashtags,
            createdAt: version.createdAt,
            mediaAssets: await Promise.all(
              version.mediaAssets.map(async (asset) => ({
                id: asset.id,
                fileName: asset.fileName,
                mimeType: asset.mimeType,
                kind: asset.kind,
                sortOrder: asset.sortOrder,
                signedUrl: await this.storageService.createSignedReadUrl(asset.storagePath),
              })),
            ),
            decisions: version.approvalDecisions,
          })),
        ),
        comments: content.comments.map((comment) => ({
          id: comment.id,
          contentVersionId: comment.contentVersionId,
          type: comment.type,
          body: comment.body,
          authorName: comment.externalAuthorName || comment.authorProfile?.fullName || 'Equipe',
          createdAt: comment.createdAt,
        })),
      })),
    );

    return {
      shareLink: {
        id: shareLink.id,
        scope: shareLink.scope,
        label: shareLink.label,
        expiresAt: shareLink.expiresAt,
      },
      client: shareLink.client,
      contentPlan: shareLink.contentPlan,
      contents: sanitizedContents,
    };
  }

  async approveContent(
    rawToken: string,
    contentId: string,
    dto: PortalApproveDto,
    meta: RequestMeta,
  ) {
    const shareLink = await this.resolveActiveShareLink(rawToken);
    const content = await this.assertContentInScope(shareLink, contentId);

    if (
      content.approvalStatus !== ApprovalStatus.AWAITING_APPROVAL ||
      content.currentVersionId !== dto.contentVersionId
    ) {
      throw new ConflictException({
        code: 'VERSION_NOT_AWAITING_APPROVAL',
        message: 'Esta versão não está mais aguardando aprovação ou já foi atualizada.',
      });
    }

    const pendingRequest = await this.prisma.approvalRequest.findFirst({
      where: {
        organizationId: shareLink.organizationId,
        contentId: content.id,
        contentVersionId: dto.contentVersionId,
        status: ApprovalRequestStatus.PENDING,
      },
    });

    if (!pendingRequest) {
      throw new ConflictException({
        code: 'APPROVAL_REQUEST_NOT_PENDING',
        message: 'Não há solicitação de aprovação pendente para esta versão.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const decision = await tx.approvalDecision.create({
        data: {
          organizationId: shareLink.organizationId,
          approvalRequestId: pendingRequest.id,
          contentVersionId: dto.contentVersionId,
          shareLinkId: shareLink.id,
          decision: ApprovalDecisionType.APPROVED,
          feedback: dto.feedback?.trim() || null,
          approverName: dto.approverName.trim(),
          approverEmail: dto.approverEmail?.trim().toLowerCase() || null,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });

      await tx.approvalRequest.update({
        where: { id: pendingRequest.id },
        data: {
          status: ApprovalRequestStatus.APPROVED,
          resolvedAt: new Date(),
        },
      });

      await tx.content.update({
        where: { id: content.id },
        data: { approvalStatus: ApprovalStatus.APPROVED },
      });

      if (dto.feedback?.trim()) {
        await tx.comment.create({
          data: {
            organizationId: shareLink.organizationId,
            contentId: content.id,
            contentVersionId: dto.contentVersionId,
            type: CommentType.APPROVAL_NOTE,
            body: dto.feedback.trim(),
            externalAuthorName: dto.approverName.trim(),
            externalAuthorEmail: dto.approverEmail?.trim().toLowerCase() || null,
            shareLinkId: shareLink.id,
          },
        });
      }

      const notifyRecipientIds = Array.from(
        new Set([pendingRequest.requestedById, content.assigneeId].filter(Boolean) as string[]),
      );

      for (const recipientId of notifyRecipientIds) {
        await tx.notification.create({
          data: {
            organizationId: shareLink.organizationId,
            recipientId,
            type: NotificationType.CONTENT_APPROVED,
            title: 'Conteúdo aprovado pelo cliente',
            message: `${dto.approverName.trim()} aprovou "${content.title}" (v${content.currentVersionNumber}).`,
            entityType: 'CONTENT',
            entityId: content.id,
          },
        });
      }

      await tx.activityLog.create({
        data: {
          organizationId: shareLink.organizationId,
          externalActorName: dto.approverName.trim(),
          action: 'APPROVAL_GRANTED',
          entityType: 'CONTENT',
          entityId: content.id,
          contentVersionId: dto.contentVersionId,
          metadata: {
            approverName: dto.approverName.trim(),
            versionNumber: content.currentVersionNumber,
          },
        },
      });

      return {
        decision,
        approvalStatus: ApprovalStatus.APPROVED,
      };
    });
  }

  async requestChanges(
    rawToken: string,
    contentId: string,
    dto: PortalRequestChangesDto,
    meta: RequestMeta,
  ) {
    const shareLink = await this.resolveActiveShareLink(rawToken);
    const content = await this.assertContentInScope(shareLink, contentId);

    if (
      content.approvalStatus !== ApprovalStatus.AWAITING_APPROVAL ||
      content.currentVersionId !== dto.contentVersionId
    ) {
      throw new ConflictException({
        code: 'VERSION_NOT_AWAITING_APPROVAL',
        message: 'Esta versão não está mais aguardando aprovação ou já foi atualizada.',
      });
    }

    const pendingRequest = await this.prisma.approvalRequest.findFirst({
      where: {
        organizationId: shareLink.organizationId,
        contentId: content.id,
        contentVersionId: dto.contentVersionId,
        status: ApprovalRequestStatus.PENDING,
      },
    });

    if (!pendingRequest) {
      throw new ConflictException({
        code: 'APPROVAL_REQUEST_NOT_PENDING',
        message: 'Não há solicitação de aprovação pendente para esta versão.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const decision = await tx.approvalDecision.create({
        data: {
          organizationId: shareLink.organizationId,
          approvalRequestId: pendingRequest.id,
          contentVersionId: dto.contentVersionId,
          shareLinkId: shareLink.id,
          decision: ApprovalDecisionType.CHANGES_REQUESTED,
          feedback: dto.feedback.trim(),
          approverName: dto.approverName.trim(),
          approverEmail: dto.approverEmail?.trim().toLowerCase() || null,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });

      await tx.approvalRequest.update({
        where: { id: pendingRequest.id },
        data: {
          status: ApprovalRequestStatus.CHANGES_REQUESTED,
          resolvedAt: new Date(),
        },
      });

      await tx.content.update({
        where: { id: content.id },
        data: { approvalStatus: ApprovalStatus.CHANGES_REQUESTED },
      });

      await tx.comment.create({
        data: {
          organizationId: shareLink.organizationId,
          contentId: content.id,
          contentVersionId: dto.contentVersionId,
          type: CommentType.CHANGE_REQUEST,
          body: dto.feedback.trim(),
          externalAuthorName: dto.approverName.trim(),
          externalAuthorEmail: dto.approverEmail?.trim().toLowerCase() || null,
          shareLinkId: shareLink.id,
        },
      });

      const notifyRecipientIds = Array.from(
        new Set([pendingRequest.requestedById, content.assigneeId].filter(Boolean) as string[]),
      );

      for (const recipientId of notifyRecipientIds) {
        await tx.notification.create({
          data: {
            organizationId: shareLink.organizationId,
            recipientId,
            type: NotificationType.CHANGES_REQUESTED,
            title: 'Alteração solicitada pelo cliente',
            message: `${dto.approverName.trim()} solicitou ajustes em "${content.title}" (v${content.currentVersionNumber}).`,
            entityType: 'CONTENT',
            entityId: content.id,
          },
        });
      }

      await tx.activityLog.create({
        data: {
          organizationId: shareLink.organizationId,
          externalActorName: dto.approverName.trim(),
          action: 'CHANGES_REQUESTED',
          entityType: 'CONTENT',
          entityId: content.id,
          contentVersionId: dto.contentVersionId,
          metadata: {
            approverName: dto.approverName.trim(),
            versionNumber: content.currentVersionNumber,
          },
        },
      });

      return {
        decision,
        approvalStatus: ApprovalStatus.CHANGES_REQUESTED,
      };
    });
  }

  async addComment(rawToken: string, contentId: string, dto: PortalCommentDto) {
    const shareLink = await this.resolveActiveShareLink(rawToken);
    const content = await this.assertContentInScope(shareLink, contentId);

    const comment = await this.prisma.comment.create({
      data: {
        organizationId: shareLink.organizationId,
        contentId: content.id,
        contentVersionId: dto.contentVersionId,
        type: CommentType.EXTERNAL,
        body: dto.body.trim(),
        externalAuthorName: dto.authorName.trim(),
        externalAuthorEmail: dto.authorEmail?.trim().toLowerCase() || null,
        shareLinkId: shareLink.id,
      },
      select: {
        id: true,
        contentVersionId: true,
        type: true,
        body: true,
        externalAuthorName: true,
        createdAt: true,
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId: shareLink.organizationId,
        externalActorName: dto.authorName.trim(),
        action: 'EXTERNAL_COMMENT_CREATED',
        entityType: 'CONTENT',
        entityId: content.id,
        contentVersionId: dto.contentVersionId,
        metadata: { commentId: comment.id },
      },
    });

    return {
      id: comment.id,
      contentVersionId: comment.contentVersionId,
      type: comment.type,
      body: comment.body,
      authorName: comment.externalAuthorName,
      createdAt: comment.createdAt,
    };
  }
}
