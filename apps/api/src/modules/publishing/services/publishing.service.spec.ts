import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import {
  ApprovalStatus,
  ContentType,
  MediaAssetKind,
  PublicationAttemptStatus,
  SocialAccountStatus,
  SocialAccountType,
  SocialProvider,
  SocialPublicationStatus,
} from '@revisello/shared';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../media/storage.service';
import {
  SocialProviderAdapter,
  SocialProviderError,
} from '../../social-integrations/interfaces/social-provider.interface';
import { SocialAccountsService } from '../../social-integrations/services/social-accounts.service';
import { SocialProviderRegistry } from '../../social-integrations/services/social-provider.registry';
import { PublishingProcessorService } from '../scheduler/publishing-processor.service';
import { PublishingService } from './publishing.service';

describe('PublishingService & PublishingProcessorService', () => {
  const ORG_A = '11111111-1111-4111-8111-111111111111';
  const CLIENT_A = '22222222-2222-4222-8222-222222222222';
  const CONTENT_A = '33333333-3333-4333-8333-333333333333';
  const VERSION_V2 = '44444444-4444-4444-8444-444444444444';
  const VERSION_V1 = '55555555-5555-4555-8555-555555555555';
  const ACCOUNT_IG = '66666666-6666-4666-8666-666666666666';
  const USER_A = '77777777-7777-4777-8777-777777777777';
  const PUB_ID = '88888888-8888-4888-8888-888888888888';

  function buildSetup(overrides?: {
    approvalStatus?: ApprovalStatus;
    currentVersionId?: string;
    existingActive?: Array<{ socialAccountId: string; status: string }>;
  }) {
    const publications = new Map<string, Record<string, unknown>>();
    const attempts: Array<Record<string, unknown>> = [];

    const mockAdapter = {
      provider: SocialProvider.INSTAGRAM,
      supportsPkce: false,
      isConfigured: jest.fn(() => true),
      getAuthorizationUrl: jest.fn(() => ''),
      exchangeCodeForToken: jest.fn(),
      refreshAccessToken: jest.fn(),
      listAvailableAccounts: jest.fn(),
      validateContent: jest.fn(() => ({ valid: true, errors: [], warnings: [] })),
      publish: jest.fn(async () => ({
        status: 'PUBLISHED' as const,
        externalPostId: 'ig_media_999',
        externalPostUrl: 'https://www.instagram.com/p/abc/',
      })),
      getPublicationStatus: jest.fn(async () => ({
        status: 'PUBLISHED' as const,
        externalPostId: 'ig_media_999',
        externalPostUrl: 'https://www.instagram.com/p/abc/',
      })),
      disconnect: jest.fn(),
    } as unknown as jest.Mocked<SocialProviderAdapter>;

    const contentRecord = {
      id: CONTENT_A,
      organizationId: ORG_A,
      clientId: CLIENT_A,
      type: ContentType.IMAGE,
      approvalStatus: overrides?.approvalStatus ?? ApprovalStatus.APPROVED,
      currentVersionId: overrides?.currentVersionId ?? VERSION_V2,
    };

    const versionRecord = {
      id: VERSION_V2,
      contentId: CONTENT_A,
      organizationId: ORG_A,
      caption: 'Legenda aprovada',
      hashtags: ['revisello'],
      mediaAssets: [
        {
          id: 'media-1',
          kind: MediaAssetKind.IMAGE,
          mimeType: 'image/jpeg',
          fileName: 'post.jpg',
          storagePath: 'org/client/post.jpg',
          sizeBytes: BigInt(500_000),
          width: 1080,
          height: 1080,
          durationSeconds: null,
        },
      ],
    };

    const accountRecord = {
      id: ACCOUNT_IG,
      organizationId: ORG_A,
      clientId: CLIENT_A,
      provider: SocialProvider.INSTAGRAM,
      accountType: SocialAccountType.INSTAGRAM_BUSINESS,
      externalAccountId: '17841400000001',
      displayName: 'Cliente IG',
      status: SocialAccountStatus.CONNECTED,
      metadata: {},
    };

    const prisma = {
      content: {
        findFirst: jest.fn(async () => contentRecord),
        update: jest.fn(async () => contentRecord),
        updateMany: jest.fn(async () => ({ count: 1 })),
      },
      contentVersion: {
        findFirst: jest.fn(async ({ where }: { where: { id: string } }) => ({
          ...versionRecord,
          id: where.id,
        })),
      },
      socialAccount: {
        findMany: jest.fn(async () => [accountRecord]),
      },
      publication: {
        findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
          if (where['contentVersionId'] && where['socialAccountId']) {
            return overrides?.existingActive ?? [];
          }
          return Array.from(publications.values());
        }),
        findFirst: jest.fn(async ({ where }: { where: { id: string; organizationId: string } }) => {
          const p = publications.get(where.id);
          return p && p['organizationId'] === where.organizationId ? p : null;
        }),
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
          const p = publications.get(where.id);
          if (!p) return null;
          return {
            ...p,
            content: contentRecord,
            contentVersion: versionRecord,
            socialAccount: accountRecord,
          };
        }),
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const rec = {
            id: PUB_ID,
            attemptCount: 0,
            maxAttempts: 5,
            externalContainerId: null,
            externalPostId: null,
            externalPostUrl: null,
            ...data,
          };
          publications.set(PUB_ID, rec);
          return rec;
        }),
        update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const rec = publications.get(where.id);
          if (rec) Object.assign(rec, data);
          return rec;
        }),
        updateMany: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const rec = publications.get(where.id);
          if (!rec) return { count: 0 };
          Object.assign(rec, data);
          return { count: 1 };
        }),
      },
      publicationAttempt: {
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const rec = { id: `att-${attempts.length + 1}`, ...data };
          attempts.push(rec);
          return rec;
        }),
        update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const rec = attempts.find((a) => a['id'] === where.id);
          if (rec) Object.assign(rec, data);
          return rec;
        }),
      },
      activityLog: {
        create: jest.fn(async () => ({})),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
    } as unknown as PrismaService;

    const storageService = {
      createSignedReadUrl: jest.fn(async () => 'https://storage.supabase.test/signed/post.jpg'),
    } as unknown as StorageService;

    const registry = {
      get: jest.fn(() => mockAdapter),
    } as unknown as SocialProviderRegistry;

    const socialAccountsService = {
      getDecryptedAccessToken: jest.fn(async () => ({
        accessToken: 'decrypted-token',
        account: accountRecord,
      })),
      markAccountStatus: jest.fn(async () => undefined),
    } as unknown as SocialAccountsService;

    const processor = new PublishingProcessorService(
      prisma,
      storageService,
      registry,
      socialAccountsService,
    );

    const service = new PublishingService(prisma, registry, processor);

    return { service, processor, mockAdapter, publications, attempts, socialAccountsService };
  }

  it('blocks publishing when content is NOT approved', async () => {
    const { service } = buildSetup({ approvalStatus: ApprovalStatus.AWAITING_APPROVAL });

    await expect(
      service.createPublications(ORG_A, USER_A, {
        contentId: CONTENT_A,
        contentVersionId: VERSION_V2,
        socialAccountIds: [ACCOUNT_IG],
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('blocks publishing an outdated version different from the current approved version', async () => {
    const { service } = buildSetup({
      approvalStatus: ApprovalStatus.APPROVED,
      currentVersionId: VERSION_V2,
    });

    await expect(
      service.createPublications(ORG_A, USER_A, {
        contentId: CONTENT_A,
        contentVersionId: VERSION_V1,
        socialAccountIds: [ACCOUNT_IG],
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('prevents duplicate active publication for same version and social account', async () => {
    const { service } = buildSetup({
      existingActive: [{ socialAccountId: ACCOUNT_IG, status: SocialPublicationStatus.SCHEDULED }],
    });

    await expect(
      service.createPublications(ORG_A, USER_A, {
        contentId: CONTENT_A,
        contentVersionId: VERSION_V2,
        socialAccountIds: [ACCOUNT_IG],
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('publishes approved version immediately and records SUCCEEDED attempt', async () => {
    const { service, mockAdapter, publications, attempts } = buildSetup();

    await service.createPublications(ORG_A, USER_A, {
      contentId: CONTENT_A,
      contentVersionId: VERSION_V2,
      socialAccountIds: [ACCOUNT_IG],
    });

    expect(mockAdapter.publish).toHaveBeenCalledTimes(1);
    expect(publications.get(PUB_ID)?.['status']).toBe(SocialPublicationStatus.PUBLISHED);
    expect(publications.get(PUB_ID)?.['externalPostId']).toBe('ig_media_999');
    expect(attempts[0]?.['status']).toBe(PublicationAttemptStatus.SUCCEEDED);
  });

  it('schedules publication for future date and allows cancellation', async () => {
    const { service, mockAdapter, publications } = buildSetup();
    const futureIso = new Date(Date.now() + 3600_000).toISOString();

    await service.createPublications(ORG_A, USER_A, {
      contentId: CONTENT_A,
      contentVersionId: VERSION_V2,
      socialAccountIds: [ACCOUNT_IG],
      scheduledAt: futureIso,
      timezone: 'America/Sao_Paulo',
    });

    expect(mockAdapter.publish).not.toHaveBeenCalled();
    expect(publications.get(PUB_ID)?.['status']).toBe(SocialPublicationStatus.SCHEDULED);

    await service.cancelPublication(ORG_A, PUB_ID, USER_A);
    expect(publications.get(PUB_ID)?.['status']).toBe(SocialPublicationStatus.CANCELLED);
  });

  it('handles rate limit (429) with retry scheduling and RATE_LIMITED attempt status', async () => {
    const { service, mockAdapter, publications, attempts } = buildSetup();

    mockAdapter.publish.mockRejectedValueOnce(
      new SocialProviderError('Rate limit exceeded', {
        code: 'META_4',
        httpStatus: 429,
        retryable: true,
        rateLimited: true,
        retryAfterSeconds: 120,
      }),
    );

    await service.createPublications(ORG_A, USER_A, {
      contentId: CONTENT_A,
      contentVersionId: VERSION_V2,
      socialAccountIds: [ACCOUNT_IG],
    });

    const pub = publications.get(PUB_ID);
    expect(pub?.['status']).toBe(SocialPublicationStatus.FAILED);
    expect(pub?.['nextRetryAt']).toBeInstanceOf(Date);
    expect(attempts[0]?.['status']).toBe(PublicationAttemptStatus.RATE_LIMITED);
  });

  it('marks social account REVOKED when provider returns token expired/revoked error', async () => {
    const { service, mockAdapter, socialAccountsService } = buildSetup();

    mockAdapter.publish.mockRejectedValueOnce(
      new SocialProviderError('Invalid OAuth access token', {
        code: 'META_190',
        httpStatus: 401,
        retryable: false,
        tokenExpiredOrRevoked: true,
      }),
    );

    await service.createPublications(ORG_A, USER_A, {
      contentId: CONTENT_A,
      contentVersionId: VERSION_V2,
      socialAccountIds: [ACCOUNT_IG],
    });

    expect(socialAccountsService.markAccountStatus).toHaveBeenCalledWith(
      ORG_A,
      ACCOUNT_IG,
      SocialAccountStatus.REVOKED,
      'Invalid OAuth access token',
    );
  });
});
