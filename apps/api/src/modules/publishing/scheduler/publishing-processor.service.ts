import crypto from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ContentType,
  MediaAssetKind,
  MediaAssetStatus,
  PublicationAttemptStatus,
  PublicationStatus,
  SocialAccountStatus,
  SocialAccountType,
  SocialProvider,
  SocialPublicationStatus,
} from '@revisello/shared';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../media/storage.service';
import {
  ResolvedMediaItem,
  SocialProviderError,
} from '../../social-integrations/interfaces/social-provider.interface';
import { SocialAccountsService } from '../../social-integrations/services/social-accounts.service';
import { SocialProviderRegistry } from '../../social-integrations/services/social-provider.registry';

const STALE_LOCK_MS = 10 * 60 * 1000;
const SIGNED_URL_TTL_SECONDS = 1800;

@Injectable()
export class PublishingProcessorService {
  private readonly logger = new Logger(PublishingProcessorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly registry: SocialProviderRegistry,
    private readonly socialAccountsService: SocialAccountsService,
  ) {}

  async processDuePublications(limit = 10): Promise<{
    claimed: number;
    published: number;
    processing: number;
    failed: number;
  }> {
    const lockOwner = `worker-${crypto.randomUUID().slice(0, 8)}`;
    const staleThreshold = new Date(Date.now() - STALE_LOCK_MS);

    // Atomically claim due SCHEDULED, retryable FAILED, or stale PROCESSING publications
    const claimedIds = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT id
        FROM "Publication"
        WHERE (
          ("status" = 'SCHEDULED' AND "scheduledAt" <= NOW())
          OR ("status" = 'PENDING')
          OR ("status" = 'FAILED' AND "attemptCount" < "maxAttempts" AND "nextRetryAt" IS NOT NULL AND "nextRetryAt" <= NOW())
          OR ("status" = 'PROCESSING' AND "lockedAt" IS NOT NULL AND "lockedAt" <= ${staleThreshold})
        )
        ORDER BY COALESCE("scheduledAt", "createdAt") ASC
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      `);

      if (rows.length === 0) {
        return [];
      }

      const ids = rows.map((r) => r.id);
      await tx.publication.updateMany({
        where: { id: { in: ids } },
        data: {
          status: SocialPublicationStatus.PROCESSING,
          lockedAt: new Date(),
          lockOwner,
        },
      });

      return ids;
    });

    let published = 0;
    let processing = 0;
    let failed = 0;

    for (const id of claimedIds) {
      const resultStatus = await this.executePublication(id, true);
      if (resultStatus === SocialPublicationStatus.PUBLISHED) {
        published += 1;
      } else if (resultStatus === SocialPublicationStatus.PROCESSING) {
        processing += 1;
      } else {
        failed += 1;
      }
    }

    return {
      claimed: claimedIds.length,
      published,
      processing,
      failed,
    };
  }

  async executePublication(
    publicationId: string,
    alreadyLocked = false,
  ): Promise<SocialPublicationStatus> {
    if (!alreadyLocked) {
      const lockOwner = `direct-${crypto.randomUUID().slice(0, 8)}`;
      const updated = await this.prisma.publication.updateMany({
        where: {
          id: publicationId,
          status: {
            in: [
              SocialPublicationStatus.PENDING,
              SocialPublicationStatus.SCHEDULED,
              SocialPublicationStatus.FAILED,
            ],
          },
        },
        data: {
          status: SocialPublicationStatus.PROCESSING,
          lockedAt: new Date(),
          lockOwner,
        },
      });

      if (updated.count === 0) {
        const current = await this.prisma.publication.findUnique({
          where: { id: publicationId },
          select: { status: true },
        });
        return (current?.status as SocialPublicationStatus) ?? SocialPublicationStatus.FAILED;
      }
    }

    const publication = await this.prisma.publication.findUnique({
      where: { id: publicationId },
      include: {
        content: true,
        contentVersion: {
          include: {
            mediaAssets: {
              where: { status: MediaAssetStatus.READY },
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
        socialAccount: true,
      },
    });

    if (!publication) {
      return SocialPublicationStatus.FAILED;
    }

    const attemptNumber = publication.attemptCount + 1;
    const attempt = await this.prisma.publicationAttempt.create({
      data: {
        organizationId: publication.organizationId,
        publicationId: publication.id,
        attemptNumber,
        status: PublicationAttemptStatus.STARTED,
        startedAt: new Date(),
      },
    });

    try {
      const provider = publication.provider as SocialProvider;
      const adapter = this.registry.get(provider);

      const { accessToken, account } = await this.socialAccountsService.getDecryptedAccessToken(
        publication.organizationId,
        publication.socialAccountId,
      );

      // Reconcile uncertain/async publications before creating a duplicate post
      if (publication.externalPostId || publication.externalContainerId) {
        const statusResult = await adapter.getPublicationStatus({
          externalAccountId: account.externalAccountId,
          accessToken,
          externalContainerId: publication.externalContainerId,
          externalPostId: publication.externalPostId,
        });

        if (statusResult.status === 'PUBLISHED') {
          await this.markPublished(
            publication.id,
            publication.organizationId,
            publication.contentId,
            attempt.id,
            attemptNumber,
            statusResult.externalPostId ?? publication.externalPostId ?? null,
            statusResult.externalPostUrl ?? publication.externalPostUrl ?? null,
            publication.externalContainerId,
            statusResult.rawResponse,
          );
          return SocialPublicationStatus.PUBLISHED;
        }

        if (statusResult.status === 'PROCESSING') {
          await this.prisma.publication.update({
            where: { id: publication.id },
            data: {
              status: SocialPublicationStatus.PROCESSING,
              attemptCount: attemptNumber,
              lockedAt: new Date(),
            },
          });
          await this.prisma.publicationAttempt.update({
            where: { id: attempt.id },
            data: {
              status: PublicationAttemptStatus.STARTED,
              finishedAt: new Date(),
            },
          });
          return SocialPublicationStatus.PROCESSING;
        }
      }

      const resolvedMedia: ResolvedMediaItem[] = [];
      for (const asset of publication.contentVersion.mediaAssets) {
        const signedUrl = await this.storageService.createSignedReadUrl(
          asset.storagePath,
          SIGNED_URL_TTL_SECONDS,
        );
        if (!signedUrl) {
          throw new SocialProviderError(
            `Não foi possível gerar URL assinada temporária para a mídia ${asset.fileName}.`,
            { code: 'STORAGE_SIGNED_URL_FAILED', retryable: true },
          );
        }
        resolvedMedia.push({
          id: asset.id,
          kind: asset.kind as MediaAssetKind,
          mimeType: asset.mimeType,
          fileName: asset.fileName,
          sizeBytes: Number(asset.sizeBytes),
          width: asset.width,
          height: asset.height,
          durationSeconds: asset.durationSeconds,
          signedUrl,
        });
      }

      const result = await adapter.publish({
        externalAccountId: account.externalAccountId,
        accountType: account.accountType as SocialAccountType,
        accessToken,
        contentType: publication.content.type as ContentType,
        caption: publication.contentVersion.caption ?? '',
        hashtags: publication.contentVersion.hashtags ?? [],
        media: resolvedMedia,
        metadata: (account.metadata as Record<string, unknown> | null) ?? undefined,
        existingContainerId: publication.externalContainerId,
      });

      if (result.status === 'PROCESSING') {
        await this.prisma.publication.update({
          where: { id: publication.id },
          data: {
            status: SocialPublicationStatus.PROCESSING,
            externalContainerId: result.externalContainerId ?? publication.externalContainerId,
            attemptCount: attemptNumber,
            lockedAt: new Date(),
            lastErrorCode: null,
            lastErrorMessage: null,
          },
        });
        await this.prisma.publicationAttempt.update({
          where: { id: attempt.id },
          data: {
            status: PublicationAttemptStatus.STARTED,
            finishedAt: new Date(),
          },
        });
        await this.syncContentPublicationStatus(publication.organizationId, publication.contentId);
        return SocialPublicationStatus.PROCESSING;
      }

      await this.markPublished(
        publication.id,
        publication.organizationId,
        publication.contentId,
        attempt.id,
        attemptNumber,
        result.externalPostId ?? null,
        result.externalPostUrl ?? null,
        result.externalContainerId ?? publication.externalContainerId,
        result.rawResponse,
      );

      return SocialPublicationStatus.PUBLISHED;
    } catch (err) {
      const isProviderErr = err instanceof SocialProviderError;
      const errorCode = isProviderErr ? err.options.code : 'PUBLISHING_UNEXPECTED_ERROR';
      const errorMessage =
        err instanceof Error ? err.message : 'Erro desconhecido durante a publicação.';
      const httpStatus = isProviderErr ? err.options.httpStatus ?? null : null;
      const isRateLimited = isProviderErr && Boolean(err.options.rateLimited);
      const isRetryable = isProviderErr ? Boolean(err.options.retryable) : false;

      if (isProviderErr && err.options.tokenExpiredOrRevoked) {
        await this.socialAccountsService.markAccountStatus(
          publication.organizationId,
          publication.socialAccountId,
          SocialAccountStatus.REVOKED,
          errorMessage,
        );
      }

      const canRetry = isRetryable && attemptNumber < publication.maxAttempts;
      const backoffSeconds = isProviderErr && err.options.retryAfterSeconds
        ? err.options.retryAfterSeconds
        : Math.min(3600, Math.pow(2, attemptNumber) * 60);
      const nextRetryAt = canRetry ? new Date(Date.now() + backoffSeconds * 1000) : null;

      await this.prisma.publication.update({
        where: { id: publication.id },
        data: {
          status: SocialPublicationStatus.FAILED,
          attemptCount: attemptNumber,
          nextRetryAt,
          lockedAt: null,
          lockOwner: null,
          lastErrorCode: errorCode,
          lastErrorMessage: errorMessage.slice(0, 500),
        },
      });

      await this.prisma.publicationAttempt.update({
        where: { id: attempt.id },
        data: {
          status: isRateLimited
            ? PublicationAttemptStatus.RATE_LIMITED
            : PublicationAttemptStatus.FAILED,
          httpStatus,
          errorCode,
          errorMessage: errorMessage.slice(0, 500),
          providerResponse: isProviderErr
            ? ((err.options.providerResponse ?? null) as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          finishedAt: new Date(),
        },
      });

      await this.syncContentPublicationStatus(publication.organizationId, publication.contentId);
      this.logger.warn(
        `Publication ${publication.id} failed (${errorCode}, attempt ${attemptNumber}/${publication.maxAttempts}): ${errorMessage}`,
      );
      return SocialPublicationStatus.FAILED;
    }
  }

  private async markPublished(
    publicationId: string,
    organizationId: string,
    contentId: string,
    attemptId: string,
    attemptNumber: number,
    externalPostId: string | null,
    externalPostUrl: string | null,
    externalContainerId: string | null,
    rawResponse?: Record<string, unknown>,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.publication.update({
        where: { id: publicationId },
        data: {
          status: SocialPublicationStatus.PUBLISHED,
          publishedAt: now,
          externalPostId,
          externalPostUrl,
          externalContainerId,
          attemptCount: attemptNumber,
          nextRetryAt: null,
          lockedAt: null,
          lockOwner: null,
          lastErrorCode: null,
          lastErrorMessage: null,
        },
      });

      await tx.publicationAttempt.update({
        where: { id: attemptId },
        data: {
          status: PublicationAttemptStatus.SUCCEEDED,
          providerResponse: rawResponse ? (rawResponse as Prisma.InputJsonValue) : Prisma.JsonNull,
          finishedAt: now,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId,
          action: 'CONTENT_PUBLISHED_TO_SOCIAL',
          entityType: 'Publication',
          entityId: publicationId,
          metadata: {
            contentId,
            externalPostId,
            externalPostUrl,
          },
        },
      });
    });

    await this.syncContentPublicationStatus(organizationId, contentId);
  }

  async syncContentPublicationStatus(organizationId: string, contentId: string): Promise<void> {
    const publications = await this.prisma.publication.findMany({
      where: { organizationId, contentId },
      select: { status: true },
    });

    if (publications.length === 0) {
      return;
    }

    const statuses = new Set(publications.map((p) => p.status));
    let aggregated: PublicationStatus = PublicationStatus.UNSCHEDULED;

    if (statuses.has(SocialPublicationStatus.PROCESSING)) {
      aggregated = PublicationStatus.PROCESSING;
    } else if (statuses.has(SocialPublicationStatus.FAILED)) {
      aggregated = PublicationStatus.FAILED;
    } else if (
      statuses.has(SocialPublicationStatus.SCHEDULED) ||
      statuses.has(SocialPublicationStatus.PENDING)
    ) {
      aggregated = PublicationStatus.SCHEDULED;
    } else if (statuses.has(SocialPublicationStatus.PUBLISHED)) {
      aggregated = PublicationStatus.PUBLISHED;
    } else if (statuses.has(SocialPublicationStatus.CANCELLED)) {
      aggregated = PublicationStatus.CANCELLED;
    }

    await this.prisma.content.updateMany({
      where: { id: contentId, organizationId },
      data: { publicationStatus: aggregated },
    });
  }
}
