import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EnvConfig } from '../../config/env';
import { PlansService } from '../plans/plans.service';
import { MediaService } from './media.service';
import { StorageService } from './storage.service';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const CLIENT_ID = '33333333-3333-4333-8333-333333333333';
const ACTOR_ID = '22222222-2222-4222-8222-222222222222';

describe('MediaService (Upload Validation, Quotas & Cross-Tenant Isolation)', () => {
  let service: MediaService;
  let prisma: {
    client: { findFirst: jest.Mock };
    mediaAsset: { create: jest.Mock; findFirst: jest.Mock };
  };
  let plansService: { assertCanUploadBytes: jest.Mock };
  let storageService: {
    getBucketName: jest.Mock;
    createSignedUploadUrl: jest.Mock;
    createSignedReadUrl: jest.Mock;
    deleteObject: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      client: { findFirst: jest.fn() },
      mediaAsset: { create: jest.fn(), findFirst: jest.fn() },
    };

    const config = {
      get: jest.fn((key: string) => {
        if (key === 'UPLOAD_MAX_IMAGE_BYTES') return 15 * 1024 * 1024;
        if (key === 'UPLOAD_MAX_DOCUMENT_BYTES') return 25 * 1024 * 1024;
        if (key === 'UPLOAD_MAX_VIDEO_BYTES') return 150 * 1024 * 1024;
        return undefined;
      }),
    };

    plansService = {
      assertCanUploadBytes: jest.fn().mockResolvedValue(undefined),
    };

    storageService = {
      getBucketName: jest.fn().mockReturnValue('media'),
      createSignedUploadUrl: jest
        .fn()
        .mockResolvedValue({ signedUrl: 'https://storage.signed/upload', token: 'tok' }),
      createSignedReadUrl: jest.fn().mockResolvedValue('https://storage.signed/read'),
      deleteObject: jest.fn().mockResolvedValue(undefined),
    };

    service = new MediaService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService<EnvConfig, true>,
      plansService as unknown as PlansService,
      storageService as unknown as StorageService,
    );
  });

  it('rejects unsupported MIME types (e.g., executable or HTML)', async () => {
    await expect(
      service.presignUpload(ORG_A_ID, ACTOR_ID, {
        clientId: CLIENT_ID,
        fileName: 'evil.html',
        mimeType: 'text/html',
        sizeBytes: 1024,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects files exceeding the per-type size limit', async () => {
    await expect(
      service.presignUpload(ORG_A_ID, ACTOR_ID, {
        clientId: CLIENT_ID,
        fileName: 'huge.png',
        mimeType: 'image/png',
        sizeBytes: 20 * 1024 * 1024,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces organization storage quota from plan', async () => {
    plansService.assertCanUploadBytes.mockRejectedValue(
      new ForbiddenException('PLAN_STORAGE_LIMIT_REACHED'),
    );

    await expect(
      service.presignUpload(ORG_A_ID, ACTOR_ID, {
        clientId: CLIENT_ID,
        fileName: 'ok.png',
        mimeType: 'image/png',
        sizeBytes: 1024,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('sanitizes fileName against path traversal and prefixes storagePath with organizationId/clientId', async () => {
    prisma.client.findFirst.mockResolvedValue({ id: CLIENT_ID });
    prisma.mediaAsset.create.mockImplementation(
      async ({ data }: { data: { id: string; storagePath: string; fileName: string; sizeBytes: bigint } }) =>
        data,
    );

    const res = await service.presignUpload(ORG_A_ID, ACTOR_ID, {
      clientId: CLIENT_ID,
      fileName: '../../secret/banner versão 1.png',
      mimeType: 'image/png',
      sizeBytes: 2048,
    });

    expect(res.asset.storagePath.startsWith(`${ORG_A_ID}/${CLIENT_ID}/`)).toBe(true);
    expect(res.asset.storagePath).not.toContain('..');
    expect(res.uploadUrl).toBe('https://storage.signed/upload');
  });

  it('prevents cross-tenant media access when asset belongs to another organization', async () => {
    prisma.mediaAsset.findFirst.mockResolvedValue(null);

    await expect(service.getSignedUrl(ORG_A_ID, 'other-org-asset')).rejects.toThrow(
      NotFoundException,
    );
  });
});
