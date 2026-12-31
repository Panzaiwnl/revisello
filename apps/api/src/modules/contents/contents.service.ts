import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ApprovalStatus,
  canTransitionApprovalStatus,
  MediaAssetStatus,
  MemberStatus,
  PublicationStatus,
} from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StorageService } from '../media/storage.service';
import {
  CreateContentDto,
  CreateContentVersionDto,
  ListContentsQueryDto,
  ReorderMediaDto,
  UpdateApprovalStatusDto,
  UpdateContentDto,
  UpdatePublicationStatusDto,
} from './dto/content.dto';

@Injectable()
export class ContentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  async list(organizationId: string, query: ListContentsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    const where: Prisma.ContentWhereInput = {
      organizationId,
      ...(query.clientId ? { clientId: query.clientId } : {}),
      ...(query.contentPlanId ? { contentPlanId: query.contentPlanId } : {}),
      ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
      ...(query.platform ? { platform: query.platform } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.approvalStatus ? { approvalStatus: query.approvalStatus } : {}),
      ...(query.from || query.to
        ? {
            scheduledAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(query.search?.trim()
        ? { title: { contains: query.search.trim(), mode: 'insensitive' } }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.content.findMany({
        where,
        include: {
          client: { select: { id: true, name: true, logoUrl: true, brandIdentity: true } },
          contentPlan: { select: { id: true, title: true } },
          assignee: { select: { id: true, fullName: true, avatarUrl: true } },
          versions: {
            orderBy: { versionNumber: 'desc' },
            take: 1,
            include: {
              mediaAssets: {
                where: { status: MediaAssetStatus.READY },
                orderBy: { sortOrder: 'asc' },
                take: 1,
              },
            },
          },
        },
        orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.content.count({ where }),
    ]);

    const enriched = await Promise.all(
      items.map(async (item) => {
        const latestVersion = item.versions[0] ?? null;
        const coverAsset = latestVersion?.mediaAssets[0] ?? null;
        const coverUrl = coverAsset
          ? await this.storageService.createSignedReadUrl(coverAsset.storagePath)
          : null;

        return {
          ...item,
          coverUrl,
          latestCaption: latestVersion?.caption ?? null,
          versions: undefined,
        };
      }),
    );

    return {
      data: enriched,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findById(organizationId: string, contentId: string) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
      include: {
        client: { select: { id: true, name: true, logoUrl: true, brandIdentity: true } },
        contentPlan: { select: { id: true, title: true } },
        assignee: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
        createdBy: { select: { id: true, fullName: true } },
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: {
            createdBy: { select: { id: true, fullName: true } },
            mediaAssets: {
              where: { status: MediaAssetStatus.READY },
              orderBy: { sortOrder: 'asc' },
            },
            approvalDecisions: {
              orderBy: { decidedAt: 'desc' },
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

    const versionsWithUrls = await Promise.all(
      content.versions.map(async (version) => ({
        ...version,
        mediaAssets: await Promise.all(
          version.mediaAssets.map(async (asset) => ({
            ...asset,
            sizeBytes: Number(asset.sizeBytes),
            signedUrl: await this.storageService.createSignedReadUrl(asset.storagePath),
          })),
        ),
      })),
    );

    return {
      ...content,
      versions: versionsWithUrls,
      currentVersion:
        versionsWithUrls.find((v) => v.id === content.currentVersionId) ??
        versionsWithUrls[0] ??
        null,
    };
  }

  async create(organizationId: string, actorId: string, dto: CreateContentDto) {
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

    if (dto.contentPlanId) {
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

    if (dto.assigneeId) {
      const member = await this.prisma.organizationMember.findFirst({
        where: { organizationId, profileId: dto.assigneeId, status: MemberStatus.ACTIVE },
        select: { id: true },
      });
      if (!member) {
        throw new BadRequestException({
          code: 'INVALID_ASSIGNEE',
          message: 'O responsável selecionado não é um membro ativo desta organização.',
        });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const content = await tx.content.create({
        data: {
          organizationId,
          clientId: client.id,
          contentPlanId: dto.contentPlanId ?? null,
          assigneeId: dto.assigneeId ?? null,
          createdById: actorId,
          title: dto.title.trim(),
          type: dto.type,
          platform: dto.platform,
          approvalStatus: ApprovalStatus.DRAFT,
          publicationStatus: PublicationStatus.UNSCHEDULED,
          scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
          currentVersionNumber: 1,
        },
      });

      const version = await tx.contentVersion.create({
        data: {
          organizationId,
          contentId: content.id,
          versionNumber: 1,
          description: dto.description?.trim() || null,
          caption: dto.caption?.trim() || null,
          hashtags: dto.hashtags ?? [],
          createdById: actorId,
        },
      });

      const updatedContent = await tx.content.update({
        where: { id: content.id },
        data: { currentVersionId: version.id },
      });

      await tx.activityLog.create({
        data: {
          organizationId,
          actorProfileId: actorId,
          action: 'CONTENT_CREATED',
          entityType: 'CONTENT',
          entityId: content.id,
          contentVersionId: version.id,
          metadata: { title: content.title, type: content.type, platform: content.platform },
        },
      });

      return {
        ...updatedContent,
        currentVersion: version,
      };
    });
  }

  async update(
    organizationId: string,
    actorId: string,
    contentId: string,
    dto: UpdateContentDto,
  ) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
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
    const hasVersionContentEdit =
      dto.description !== undefined || dto.caption !== undefined || dto.hashtags !== undefined;

    const mustForkVersion =
      hasVersionContentEdit &&
      (content.approvalStatus === ApprovalStatus.APPROVED || currentVersion?.isLocked);

    return this.prisma.$transaction(async (tx) => {
      let nextVersionId = content.currentVersionId;
      let nextVersionNumber = content.currentVersionNumber;
      let nextApprovalStatus = content.approvalStatus;

      if (mustForkVersion && currentVersion) {
        nextVersionNumber = content.currentVersionNumber + 1;
        const forked = await tx.contentVersion.create({
          data: {
            organizationId,
            contentId: content.id,
            versionNumber: nextVersionNumber,
            description:
              dto.description !== undefined
                ? dto.description.trim() || null
                : currentVersion.description,
            caption:
              dto.caption !== undefined ? dto.caption.trim() || null : currentVersion.caption,
            hashtags: dto.hashtags !== undefined ? dto.hashtags : currentVersion.hashtags,
            changeSummary:
              dto.changeSummary?.trim() || 'Nova versão gerada após edição de conteúdo aprovado.',
            createdById: actorId,
          },
        });
        nextVersionId = forked.id;
        nextApprovalStatus = ApprovalStatus.IN_PRODUCTION;

        await tx.activityLog.create({
          data: {
            organizationId,
            actorProfileId: actorId,
            action: 'VERSION_CREATED',
            entityType: 'CONTENT',
            entityId: content.id,
            contentVersionId: forked.id,
            metadata: {
              versionNumber: nextVersionNumber,
              fromStatus: content.approvalStatus,
              toStatus: nextApprovalStatus,
            },
          },
        });
      } else if (hasVersionContentEdit && currentVersion) {
        await tx.contentVersion.update({
          where: { id: currentVersion.id },
          data: {
            ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
            ...(dto.caption !== undefined ? { caption: dto.caption.trim() || null } : {}),
            ...(dto.hashtags !== undefined ? { hashtags: dto.hashtags } : {}),
          },
        });
      }

      const updated = await tx.content.update({
        where: { id: content.id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.platform !== undefined ? { platform: dto.platform } : {}),
          ...(dto.contentPlanId !== undefined ? { contentPlanId: dto.contentPlanId } : {}),
          ...(dto.assigneeId !== undefined ? { assigneeId: dto.assigneeId } : {}),
          ...(dto.scheduledAt !== undefined
            ? { scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null }
            : {}),
          currentVersionId: nextVersionId,
          currentVersionNumber: nextVersionNumber,
          approvalStatus: nextApprovalStatus,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId,
          actorProfileId: actorId,
          action: 'CONTENT_UPDATED',
          entityType: 'CONTENT',
          entityId: content.id,
          contentVersionId: nextVersionId,
          metadata: { updatedFields: Object.keys(dto), forkedNewVersion: mustForkVersion },
        },
      });

      return updated;
    });
  }

  async createVersion(
    organizationId: string,
    actorId: string,
    contentId: string,
    dto: CreateContentVersionDto,
  ) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });

    if (!content) {
      throw new NotFoundException({
        code: 'CONTENT_NOT_FOUND',
        message: 'Conteúdo não encontrado nesta organização.',
      });
    }

    const previous = content.versions[0];
    const nextVersionNumber = content.currentVersionNumber + 1;
    const shouldReturnToProduction =
      content.approvalStatus === ApprovalStatus.APPROVED ||
      content.approvalStatus === ApprovalStatus.CHANGES_REQUESTED ||
      content.approvalStatus === ApprovalStatus.AWAITING_APPROVAL;

    return this.prisma.$transaction(async (tx) => {
      const version = await tx.contentVersion.create({
        data: {
          organizationId,
          contentId: content.id,
          versionNumber: nextVersionNumber,
          description:
            dto.description !== undefined
              ? dto.description.trim() || null
              : (previous?.description ?? null),
          caption:
            dto.caption !== undefined ? dto.caption.trim() || null : (previous?.caption ?? null),
          hashtags: dto.hashtags !== undefined ? dto.hashtags : (previous?.hashtags ?? []),
          changeSummary: dto.changeSummary?.trim() || null,
          createdById: actorId,
        },
      });

      const nextStatus = shouldReturnToProduction
        ? ApprovalStatus.IN_PRODUCTION
        : content.approvalStatus;

      await tx.content.update({
        where: { id: content.id },
        data: {
          currentVersionId: version.id,
          currentVersionNumber: nextVersionNumber,
          approvalStatus: nextStatus,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId,
          actorProfileId: actorId,
          action: 'VERSION_CREATED',
          entityType: 'CONTENT',
          entityId: content.id,
          contentVersionId: version.id,
          metadata: {
            versionNumber: nextVersionNumber,
            fromStatus: content.approvalStatus,
            toStatus: nextStatus,
          },
        },
      });

      return version;
    });
  }

  async listVersions(organizationId: string, contentId: string) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
      select: { id: true },
    });

    if (!content) {
      throw new NotFoundException({
        code: 'CONTENT_NOT_FOUND',
        message: 'Conteúdo não encontrado nesta organização.',
      });
    }

    const versions = await this.prisma.contentVersion.findMany({
      where: { contentId: content.id, organizationId },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        mediaAssets: {
          where: { status: MediaAssetStatus.READY },
          orderBy: { sortOrder: 'asc' },
        },
        approvalDecisions: {
          orderBy: { decidedAt: 'desc' },
        },
      },
      orderBy: { versionNumber: 'desc' },
    });

    return Promise.all(
      versions.map(async (version) => ({
        ...version,
        mediaAssets: await Promise.all(
          version.mediaAssets.map(async (asset) => ({
            ...asset,
            sizeBytes: Number(asset.sizeBytes),
            signedUrl: await this.storageService.createSignedReadUrl(asset.storagePath),
          })),
        ),
      })),
    );
  }

  async transitionStatus(
    organizationId: string,
    actorId: string,
    contentId: string,
    dto: UpdateApprovalStatusDto,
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

    const from = content.approvalStatus as ApprovalStatus;
    const to = dto.status;

    if (!canTransitionApprovalStatus(from, to)) {
      throw new UnprocessableEntityException({
        code: 'INVALID_STATUS_TRANSITION',
        message: `Não é possível transicionar o conteúdo de ${from} diretamente para ${to}.`,
      });
    }

    const currentVersion = content.versions[0];
    if (to === ApprovalStatus.AWAITING_APPROVAL) {
      const hasText = Boolean(currentVersion?.caption?.trim() || currentVersion?.description?.trim());
      const hasMedia = (currentVersion?.mediaAssets.length ?? 0) > 0;
      if (!hasText && !hasMedia) {
        throw new BadRequestException({
          code: 'EMPTY_CONTENT_FOR_APPROVAL',
          message: 'Adicione ao menos uma legenda, descrição ou mídia antes de enviar para aprovação.',
        });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      if (to === ApprovalStatus.AWAITING_APPROVAL && currentVersion) {
        await tx.contentVersion.update({
          where: { id: currentVersion.id },
          data: { isLocked: true },
        });
      }

      const updated = await tx.content.update({
        where: { id: content.id },
        data: {
          approvalStatus: to,
          archivedAt: to === ApprovalStatus.ARCHIVED ? new Date() : null,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId,
          actorProfileId: actorId,
          action: 'STATUS_CHANGED',
          entityType: 'CONTENT',
          entityId: content.id,
          contentVersionId: content.currentVersionId,
          metadata: { fromStatus: from, toStatus: to },
        },
      });

      return updated;
    });
  }

  async updatePublicationStatus(
    organizationId: string,
    actorId: string,
    contentId: string,
    dto: UpdatePublicationStatusDto,
  ) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
    });

    if (!content) {
      throw new NotFoundException({
        code: 'CONTENT_NOT_FOUND',
        message: 'Conteúdo não encontrado nesta organização.',
      });
    }

    const updated = await this.prisma.content.update({
      where: { id: content.id },
      data: { publicationStatus: dto.publicationStatus },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'PUBLICATION_STATUS_CHANGED',
        entityType: 'CONTENT',
        entityId: content.id,
        metadata: {
          fromStatus: content.publicationStatus,
          toStatus: dto.publicationStatus,
        },
      },
    });

    return updated;
  }

  async reorderMedia(
    organizationId: string,
    contentId: string,
    dto: ReorderMediaDto,
  ) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
      select: { id: true, currentVersionId: true },
    });

    if (!content || !content.currentVersionId) {
      throw new NotFoundException({
        code: 'CONTENT_NOT_FOUND',
        message: 'Conteúdo não encontrado nesta organização.',
      });
    }

    await this.prisma.$transaction(
      dto.mediaAssetIds.map((assetId, index) =>
        this.prisma.mediaAsset.updateMany({
          where: {
            id: assetId,
            organizationId,
            contentVersionId: content.currentVersionId,
          },
          data: { sortOrder: index },
        }),
      ),
    );

    return { reordered: true };
  }
}
