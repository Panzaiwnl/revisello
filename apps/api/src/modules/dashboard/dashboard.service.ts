import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ApprovalRequestStatus,
  ApprovalStatus,
  ClientStatus,
  ContentType,
  MediaAssetStatus,
  SocialPlatform,
} from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StorageService } from '../media/storage.service';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  async getSummary(
    organizationId: string,
    filters: { clientId?: string; from?: string; to?: string },
  ) {
    const now = new Date();
    const contentBaseWhere: Prisma.ContentWhereInput = {
      organizationId,
      ...(filters.clientId ? { clientId: filters.clientId } : {}),
      ...(filters.from || filters.to
        ? {
            scheduledAt: {
              ...(filters.from ? { gte: new Date(filters.from) } : {}),
              ...(filters.to ? { lte: new Date(filters.to) } : {}),
            },
          }
        : {}),
    };

    const [
      activeClients,
      inProduction,
      awaitingApproval,
      approved,
      changesRequested,
      overdueApprovals,
      upcomingDeliveries,
      upcomingPublications,
      recentActivities,
    ] = await Promise.all([
      this.prisma.client.count({
        where: {
          organizationId,
          status: ClientStatus.ACTIVE,
          ...(filters.clientId ? { id: filters.clientId } : {}),
        },
      }),
      this.prisma.content.count({
        where: {
          ...contentBaseWhere,
          approvalStatus: {
            in: [ApprovalStatus.DRAFT, ApprovalStatus.IN_PRODUCTION, ApprovalStatus.INTERNAL_REVIEW],
          },
        },
      }),
      this.prisma.content.count({
        where: { ...contentBaseWhere, approvalStatus: ApprovalStatus.AWAITING_APPROVAL },
      }),
      this.prisma.content.count({
        where: { ...contentBaseWhere, approvalStatus: ApprovalStatus.APPROVED },
      }),
      this.prisma.content.count({
        where: { ...contentBaseWhere, approvalStatus: ApprovalStatus.CHANGES_REQUESTED },
      }),
      this.prisma.approvalRequest.count({
        where: {
          organizationId,
          status: ApprovalRequestStatus.PENDING,
          ...(filters.clientId ? { content: { clientId: filters.clientId } } : {}),
          OR: [{ dueAt: { lt: now } }, { content: { scheduledAt: { lt: now } } }],
        },
      }),
      this.prisma.content.findMany({
        where: {
          organizationId,
          ...(filters.clientId ? { clientId: filters.clientId } : {}),
          approvalStatus: { notIn: [ApprovalStatus.APPROVED, ApprovalStatus.ARCHIVED] },
          scheduledAt: { gte: now },
        },
        select: {
          id: true,
          title: true,
          type: true,
          platform: true,
          approvalStatus: true,
          scheduledAt: true,
          client: { select: { id: true, name: true } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 8,
      }),
      this.prisma.content.findMany({
        where: {
          organizationId,
          ...(filters.clientId ? { clientId: filters.clientId } : {}),
          approvalStatus: ApprovalStatus.APPROVED,
          scheduledAt: { gte: now },
        },
        select: {
          id: true,
          title: true,
          type: true,
          platform: true,
          publicationStatus: true,
          scheduledAt: true,
          client: { select: { id: true, name: true } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 8,
      }),
      this.prisma.activityLog.findMany({
        where: { organizationId },
        include: {
          actorProfile: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
    ]);

    return {
      metrics: {
        activeClients,
        inProduction,
        awaitingApproval,
        approved,
        changesRequested,
        overdueApprovals,
      },
      upcomingDeliveries,
      upcomingPublications,
      recentActivities: recentActivities.map((log) => ({
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        actorName: log.actorProfile?.fullName || log.externalActorName || 'Sistema',
        metadata: log.metadata,
        createdAt: log.createdAt,
      })),
    };
  }

  async getInstagramFeedPreview(organizationId: string, clientId: string) {
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, organizationId },
      select: {
        id: true,
        name: true,
        companyName: true,
        logoUrl: true,
        socialLinks: true,
        brandIdentity: true,
      },
    });

    if (!client) {
      throw new NotFoundException({
        code: 'CLIENT_NOT_FOUND',
        message: 'Cliente não encontrado nesta organização.',
      });
    }

    const contents = await this.prisma.content.findMany({
      where: {
        organizationId,
        clientId: client.id,
        platform: SocialPlatform.INSTAGRAM,
        approvalStatus: { not: ApprovalStatus.ARCHIVED },
        type: { not: ContentType.STORIES },
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          include: {
            mediaAssets: {
              where: { status: MediaAssetStatus.READY },
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
      },
      orderBy: [{ scheduledAt: 'desc' }, { createdAt: 'desc' }],
      take: 36,
    });

    const posts = await Promise.all(
      contents.map(async (content) => {
        const latestVersion = content.versions[0] ?? null;
        const mediaAssets = await Promise.all(
          (latestVersion?.mediaAssets ?? []).map(async (asset) => ({
            id: asset.id,
            fileName: asset.fileName,
            kind: asset.kind,
            mimeType: asset.mimeType,
            sortOrder: asset.sortOrder,
            signedUrl: await this.storageService.createSignedReadUrl(asset.storagePath),
          })),
        );

        return {
          id: content.id,
          title: content.title,
          type: content.type,
          approvalStatus: content.approvalStatus,
          publicationStatus: content.publicationStatus,
          scheduledAt: content.scheduledAt,
          caption: latestVersion?.caption ?? null,
          hashtags: latestVersion?.hashtags ?? [],
          mediaAssets,
        };
      }),
    );

    return {
      client,
      posts,
    };
  }
}
