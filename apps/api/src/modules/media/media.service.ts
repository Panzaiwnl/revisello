import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { MediaAssetKind, MediaAssetStatus } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EnvConfig } from '../../config/env';
import { PlansService } from '../plans/plans.service';
import { ListMediaQueryDto, PresignMediaDto } from './dto/media.dto';
import { StorageService } from './storage.service';

const ALLOWED_MIME_TYPES: Record<string, MediaAssetKind> = {
  'image/jpeg': MediaAssetKind.IMAGE,
  'image/png': MediaAssetKind.IMAGE,
  'image/webp': MediaAssetKind.IMAGE,
  'image/gif': MediaAssetKind.IMAGE,
  'video/mp4': MediaAssetKind.VIDEO,
  'video/quicktime': MediaAssetKind.VIDEO,
  'video/webm': MediaAssetKind.VIDEO,
  'application/pdf': MediaAssetKind.DOCUMENT,
};

function sanitizeFileName(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^\.+/, '');
  return cleaned.slice(0, 120) || 'file';
}

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<EnvConfig, true>,
    private readonly plansService: PlansService,
    private readonly storageService: StorageService,
  ) {}

  private getMaxSizeForKind(kind: MediaAssetKind): number {
    switch (kind) {
      case MediaAssetKind.IMAGE:
        return this.config.get('UPLOAD_MAX_IMAGE_BYTES', { infer: true });
      case MediaAssetKind.VIDEO:
        return this.config.get('UPLOAD_MAX_VIDEO_BYTES', { infer: true });
      case MediaAssetKind.DOCUMENT:
        return this.config.get('UPLOAD_MAX_DOCUMENT_BYTES', { infer: true });
    }
  }

  async presignUpload(organizationId: string, actorId: string, dto: PresignMediaDto) {
    const normalizedMime = dto.mimeType.trim().toLowerCase();
    const kind = ALLOWED_MIME_TYPES[normalizedMime];

    if (!kind) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: `Formato de arquivo não permitido (${dto.mimeType}).`,
      });
    }

    const maxBytes = this.getMaxSizeForKind(kind);
    if (dto.sizeBytes > maxBytes) {
      const maxMb = Math.round(maxBytes / (1024 * 1024));
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `O arquivo excede o limite máximo de ${maxMb} MB para este tipo de mídia.`,
      });
    }

    await this.plansService.assertCanUploadBytes(organizationId, dto.sizeBytes);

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

    let contentVersionId = dto.contentVersionId ?? null;
    if (dto.contentId) {
      const content = await this.prisma.content.findFirst({
        where: { id: dto.contentId, organizationId, clientId: client.id },
        select: { id: true, currentVersionId: true },
      });
      if (!content) {
        throw new NotFoundException({
          code: 'CONTENT_NOT_FOUND',
          message: 'Conteúdo não encontrado para este cliente nesta organização.',
        });
      }
      if (!contentVersionId) {
        contentVersionId = content.currentVersionId;
      }
    }

    if (contentVersionId) {
      const version = await this.prisma.contentVersion.findFirst({
        where: { id: contentVersionId, organizationId },
        select: { id: true, isLocked: true },
      });
      if (!version) {
        throw new NotFoundException({
          code: 'CONTENT_VERSION_NOT_FOUND',
          message: 'Versão de conteúdo não encontrada nesta organização.',
        });
      }
      if (version.isLocked) {
        throw new BadRequestException({
          code: 'VERSION_LOCKED',
          message: 'Esta versão está travada. Crie uma nova versão para adicionar mídias.',
        });
      }
    }

    const assetId = randomUUID();
    const safeName = sanitizeFileName(dto.fileName);
    const storagePath = `${organizationId}/${client.id}/${assetId}-${safeName}`;

    const signed = await this.storageService.createSignedUploadUrl(storagePath);

    const asset = await this.prisma.mediaAsset.create({
      data: {
        id: assetId,
        organizationId,
        clientId: client.id,
        contentId: dto.contentId ?? null,
        contentVersionId,
        uploadedById: actorId,
        bucket: this.storageService.getBucketName(),
        storagePath,
        fileName: safeName,
        mimeType: normalizedMime,
        kind,
        sizeBytes: BigInt(dto.sizeBytes),
        sortOrder: dto.sortOrder ?? 0,
        status: MediaAssetStatus.PENDING,
      },
    });

    return {
      asset: {
        ...asset,
        sizeBytes: Number(asset.sizeBytes),
      },
      uploadUrl: signed.signedUrl,
      token: signed.token,
    };
  }

  async confirmUpload(organizationId: string, actorId: string, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, organizationId },
    });

    if (!asset) {
      throw new NotFoundException({
        code: 'MEDIA_NOT_FOUND',
        message: 'Arquivo não encontrado nesta organização.',
      });
    }

    if (asset.status === MediaAssetStatus.READY) {
      const signedUrl = await this.storageService.createSignedReadUrl(asset.storagePath);
      return {
        ...asset,
        sizeBytes: Number(asset.sizeBytes),
        signedUrl,
      };
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const readyAsset = await tx.mediaAsset.update({
        where: { id: asset.id },
        data: { status: MediaAssetStatus.READY },
      });

      await tx.organization.update({
        where: { id: organizationId },
        data: {
          storageUsedBytes: { increment: asset.sizeBytes },
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId,
          actorProfileId: actorId,
          action: 'MEDIA_UPLOADED',
          entityType: 'MEDIA_ASSET',
          entityId: asset.id,
          contentVersionId: asset.contentVersionId,
          metadata: { fileName: asset.fileName, kind: asset.kind, sizeBytes: Number(asset.sizeBytes) },
        },
      });

      return readyAsset;
    });

    const signedUrl = await this.storageService.createSignedReadUrl(updated.storagePath);

    return {
      ...updated,
      sizeBytes: Number(updated.sizeBytes),
      signedUrl,
    };
  }

  async getSignedUrl(organizationId: string, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, organizationId, status: MediaAssetStatus.READY },
    });

    if (!asset) {
      throw new NotFoundException({
        code: 'MEDIA_NOT_FOUND',
        message: 'Arquivo não encontrado nesta organização.',
      });
    }

    const signedUrl = await this.storageService.createSignedReadUrl(asset.storagePath);
    return { id: asset.id, signedUrl, expiresInSeconds: 900 };
  }

  async list(organizationId: string, query: ListMediaQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    const skip = (page - 1) * limit;

    const where: Prisma.MediaAssetWhereInput = {
      organizationId,
      status: MediaAssetStatus.READY,
      ...(query.clientId ? { clientId: query.clientId } : {}),
      ...(query.contentId ? { contentId: query.contentId } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.search?.trim()
        ? { fileName: { contains: query.search.trim(), mode: 'insensitive' } }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.mediaAsset.findMany({
        where,
        include: {
          client: { select: { id: true, name: true } },
          content: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.mediaAsset.count({ where }),
    ]);

    const enriched = await Promise.all(
      items.map(async (item) => ({
        ...item,
        sizeBytes: Number(item.sizeBytes),
        signedUrl: await this.storageService.createSignedReadUrl(item.storagePath),
      })),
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

  async delete(organizationId: string, actorId: string, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, organizationId, status: { not: MediaAssetStatus.DELETED } },
    });

    if (!asset) {
      throw new NotFoundException({
        code: 'MEDIA_NOT_FOUND',
        message: 'Arquivo não encontrado nesta organização.',
      });
    }

    await this.storageService.deleteObject(asset.storagePath);

    await this.prisma.$transaction(async (tx) => {
      await tx.mediaAsset.update({
        where: { id: asset.id },
        data: { status: MediaAssetStatus.DELETED },
      });

      if (asset.status === MediaAssetStatus.READY) {
        const org = await tx.organization.findUnique({
          where: { id: organizationId },
          select: { storageUsedBytes: true },
        });
        const nextBytes =
          org && org.storageUsedBytes > asset.sizeBytes
            ? org.storageUsedBytes - asset.sizeBytes
            : 0n;
        await tx.organization.update({
          where: { id: organizationId },
          data: { storageUsedBytes: nextBytes },
        });
      }

      await tx.activityLog.create({
        data: {
          organizationId,
          actorProfileId: actorId,
          action: 'MEDIA_DELETED',
          entityType: 'MEDIA_ASSET',
          entityId: asset.id,
          metadata: { fileName: asset.fileName },
        },
      });
    });

    return { deleted: true };
  }
}
