import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ApprovalStatus,
  ContentType,
  MediaAssetKind,
  MediaAssetStatus,
  PublicationStatus,
  SocialAccountStatus,
  SocialProvider,
  SocialPublicationStatus,
} from '@revisello/shared';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SocialProviderRegistry } from '../../social-integrations/services/social-provider.registry';
import {
  CreatePublicationsDto,
  ListPublicationsQueryDto,
  ValidatePublicationsDto,
} from '../dto/publishing.dto';
import { PublishingProcessorService } from '../scheduler/publishing-processor.service';

@Injectable()
export class PublishingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: SocialProviderRegistry,
    private readonly processor: PublishingProcessorService,
  ) {}

  async validateForAccounts(organizationId: string, dto: ValidatePublicationsDto) {
    const { content, version, accounts } = await this.loadAndVerifyTargets(
      organizationId,
      dto.contentId,
      dto.contentVersionId,
      dto.socialAccountIds,
      false,
    );

    const results = accounts.map((account) => {
      const adapter = this.registry.get(account.provider as SocialProvider);
      const validation = adapter.validateContent({
        contentType: content.type as ContentType,
        caption: version.caption ?? '',
        media: version.mediaAssets.map((m) => ({
          kind: m.kind as MediaAssetKind,
          mimeType: m.mimeType,
          sizeBytes: Number(m.sizeBytes),
          width: m.width,
          height: m.height,
          durationSeconds: m.durationSeconds,
        })),
      });

      return {
        socialAccountId: account.id,
        provider: account.provider,
        displayName: account.displayName,
        ...validation,
      };
    });

    return {
      valid: results.every((r) => r.valid),
      results,
    };
  }

  async createPublications(
    organizationId: string,
    actorProfileId: string,
    dto: CreatePublicationsDto,
  ) {
    const { content, version, accounts } = await this.loadAndVerifyTargets(
      organizationId,
      dto.contentId,
      dto.contentVersionId,
      dto.socialAccountIds,
      true,
    );

    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (scheduledAt && Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_SCHEDULED_AT',
        message: 'Data de agendamento inválida.',
      });
    }

    if (scheduledAt && scheduledAt.getTime() < Date.now() - 30_000) {
      throw new UnprocessableEntityException({
        code: 'SCHEDULED_AT_IN_PAST',
        message: 'A data de agendamento deve estar no futuro.',
      });
    }

    // Validate content against every target provider before creating records
    const validationErrors: Array<{ account: string; provider: string; errors: string[] }> = [];
    for (const account of accounts) {
      const adapter = this.registry.get(account.provider as SocialProvider);
      const validation = adapter.validateContent({
        contentType: content.type as ContentType,
        caption: version.caption ?? '',
        media: version.mediaAssets.map((m) => ({
          kind: m.kind as MediaAssetKind,
          mimeType: m.mimeType,
          sizeBytes: Number(m.sizeBytes),
          width: m.width,
          height: m.height,
          durationSeconds: m.durationSeconds,
        })),
      });

      if (!validation.valid) {
        validationErrors.push({
          account: account.displayName,
          provider: account.provider,
          errors: validation.errors,
        });
      }
    }

    if (validationErrors.length > 0) {
      throw new UnprocessableEntityException({
        code: 'SOCIAL_CONTENT_VALIDATION_FAILED',
        message: validationErrors
          .map((e) => `${e.account} (${e.provider}): ${e.errors.join(' ')}`)
          .join(' | '),
        details: validationErrors,
      });
    }

    // Prevent duplicate active publications for the same (contentVersionId, socialAccountId)
    const existingActive = await this.prisma.publication.findMany({
      where: {
        organizationId,
        contentVersionId: version.id,
        socialAccountId: { in: accounts.map((a) => a.id) },
        status: {
          in: [
            SocialPublicationStatus.PENDING,
            SocialPublicationStatus.SCHEDULED,
            SocialPublicationStatus.PROCESSING,
            SocialPublicationStatus.PUBLISHED,
          ],
        },
      },
      select: { socialAccountId: true, status: true },
    });

    if (existingActive.length > 0) {
      throw new ConflictException({
        code: 'DUPLICATE_PUBLICATION',
        message:
          'Já existe uma publicação ativa ou concluída para esta versão aprovada em uma das contas selecionadas.',
      });
    }

    const initialStatus = scheduledAt
      ? SocialPublicationStatus.SCHEDULED
      : SocialPublicationStatus.PENDING;

    const created = await this.prisma.$transaction(async (tx) => {
      const records = [];
      for (const account of accounts) {
        const idempotencyKey = crypto
          .createHash('sha256')
          .update(`${organizationId}:${version.id}:${account.id}:${Date.now()}:${crypto.randomUUID()}`)
          .digest('hex');

        const pub = await tx.publication.create({
          data: {
            organizationId,
            clientId: content.clientId,
            contentId: content.id,
            contentVersionId: version.id,
            socialAccountId: account.id,
            provider: account.provider,
            status: initialStatus,
            scheduledAt,
            timezone: dto.timezone ?? 'America/Sao_Paulo',
            idempotencyKey,
            createdById: actorProfileId,
          },
          include: {
            socialAccount: {
              select: {
                id: true,
                provider: true,
                accountType: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                status: true,
              },
            },
          },
        });
        records.push(pub);
      }

      if (scheduledAt) {
        await tx.content.update({
          where: { id: content.id },
          data: {
            scheduledAt,
            publicationStatus: PublicationStatus.SCHEDULED,
          },
        });
      }

      await tx.activityLog.create({
        data: {
          organizationId,
          actorProfileId,
          action: scheduledAt ? 'PUBLICATION_SCHEDULED' : 'PUBLICATION_TRIGGERED',
          entityType: 'Content',
          entityId: content.id,
          contentVersionId: version.id,
          metadata: {
            accountCount: accounts.length,
            scheduledAt: scheduledAt?.toISOString() ?? null,
          },
        },
      });

      return records;
    });

    // If immediate publishing, execute each target independently right away
    if (!scheduledAt) {
      for (const pub of created) {
        await this.processor.executePublication(pub.id, false);
      }
    }

    return this.listPublications(organizationId, { contentId: content.id });
  }

  async listPublications(organizationId: string, query: ListPublicationsQueryDto) {
    const items = await this.prisma.publication.findMany({
      where: {
        organizationId,
        ...(query.contentId ? { contentId: query.contentId } : {}),
        ...(query.clientId ? { clientId: query.clientId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        socialAccount: {
          select: {
            id: true,
            provider: true,
            accountType: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            status: true,
          },
        },
        contentVersion: {
          select: {
            id: true,
            versionNumber: true,
          },
        },
        attempts: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            attemptNumber: true,
            status: true,
            httpStatus: true,
            errorCode: true,
            errorMessage: true,
            startedAt: true,
            finishedAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return { data: items };
  }

  async cancelPublication(
    organizationId: string,
    publicationId: string,
    actorProfileId: string,
  ) {
    const publication = await this.prisma.publication.findFirst({
      where: { id: publicationId, organizationId },
    });

    if (!publication) {
      throw new NotFoundException({
        code: 'PUBLICATION_NOT_FOUND',
        message: 'Publicação não encontrada nesta organização.',
      });
    }

    if (
      publication.status === SocialPublicationStatus.PUBLISHED ||
      publication.status === SocialPublicationStatus.PROCESSING
    ) {
      throw new UnprocessableEntityException({
        code: 'PUBLICATION_CANNOT_CANCEL',
        message: `Não é possível cancelar uma publicação em estado ${publication.status}.`,
      });
    }

    const updated = await this.prisma.publication.update({
      where: { id: publication.id },
      data: {
        status: SocialPublicationStatus.CANCELLED,
        nextRetryAt: null,
        lockedAt: null,
        lockOwner: null,
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId,
        action: 'PUBLICATION_CANCELLED',
        entityType: 'Publication',
        entityId: publication.id,
        contentVersionId: publication.contentVersionId,
      },
    });

    await this.processor.syncContentPublicationStatus(organizationId, publication.contentId);
    return updated;
  }

  async retryPublication(
    organizationId: string,
    publicationId: string,
    actorProfileId: string,
  ) {
    const publication = await this.prisma.publication.findFirst({
      where: { id: publicationId, organizationId },
      include: { content: true },
    });

    if (!publication) {
      throw new NotFoundException({
        code: 'PUBLICATION_NOT_FOUND',
        message: 'Publicação não encontrada nesta organização.',
      });
    }

    if (publication.status !== SocialPublicationStatus.FAILED) {
      throw new UnprocessableEntityException({
        code: 'PUBLICATION_NOT_FAILED',
        message: 'Somente publicações com falha podem ser reenviadas.',
      });
    }

    if (
      publication.content.approvalStatus !== ApprovalStatus.APPROVED ||
      publication.content.currentVersionId !== publication.contentVersionId
    ) {
      throw new UnprocessableEntityException({
        code: 'APPROVED_VERSION_MISMATCH',
        message:
          'A versão vinculada a esta publicação não é mais a versão aprovada atual do conteúdo.',
      });
    }

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId,
        action: 'PUBLICATION_RETRIED',
        entityType: 'Publication',
        entityId: publication.id,
        contentVersionId: publication.contentVersionId,
      },
    });

    await this.processor.executePublication(publication.id, false);
    return this.prisma.publication.findUnique({
      where: { id: publication.id },
      include: {
        socialAccount: {
          select: {
            id: true,
            provider: true,
            accountType: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            status: true,
          },
        },
        attempts: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });
  }

  private async loadAndVerifyTargets(
    organizationId: string,
    contentId: string,
    contentVersionId: string,
    socialAccountIds: string[],
    requireApproved: boolean,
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

    const version = await this.prisma.contentVersion.findFirst({
      where: { id: contentVersionId, contentId: content.id, organizationId },
      include: {
        mediaAssets: {
          where: { status: MediaAssetStatus.READY },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!version) {
      throw new NotFoundException({
        code: 'CONTENT_VERSION_NOT_FOUND',
        message: 'Versão do conteúdo não encontrada.',
      });
    }

    if (requireApproved) {
      if (content.approvalStatus !== ApprovalStatus.APPROVED) {
        throw new UnprocessableEntityException({
          code: 'CONTENT_NOT_APPROVED',
          message: 'Somente conteúdos com aprovação concluída podem ser publicados ou agendados.',
        });
      }

      if (content.currentVersionId !== version.id) {
        throw new UnprocessableEntityException({
          code: 'APPROVED_VERSION_MISMATCH',
          message:
            'Não é permitido publicar uma versão diferente da versão aprovada atual do conteúdo.',
        });
      }
    }

    const uniqueIds = Array.from(new Set(socialAccountIds));
    const accounts = await this.prisma.socialAccount.findMany({
      where: {
        id: { in: uniqueIds },
        organizationId,
        clientId: content.clientId,
      },
    });

    if (accounts.length !== uniqueIds.length) {
      throw new NotFoundException({
        code: 'SOCIAL_ACCOUNT_NOT_FOUND',
        message:
          'Uma ou mais contas sociais selecionadas não pertencem a este cliente ou organização.',
      });
    }

    const unavailable = accounts.filter((a) => a.status !== SocialAccountStatus.CONNECTED);
    if (requireApproved && unavailable.length > 0) {
      throw new UnprocessableEntityException({
        code: 'SOCIAL_ACCOUNT_UNAVAILABLE',
        message: `As contas ${unavailable.map((a) => a.displayName).join(', ')} precisam ser reconectadas antes da publicação.`,
      });
    }

    return { content, version, accounts };
  }
}
