import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MemberRole,
  MemberStatus,
  SocialAccountStatus,
  SocialAccountType,
  SocialProvider,
} from '@revisello/shared';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EnvConfig } from '../../../config/env';
import { SocialProviderAdapter } from '../interfaces/social-provider.interface';
import { OAuthStateService } from './oauth-state.service';
import { SocialAccountsService } from './social-accounts.service';
import { SocialProviderRegistry } from './social-provider.registry';
import { TokenCryptoService } from './token-crypto.service';

describe('SocialAccountsService (OAuth, Multi-tenancy & Token Refresh)', () => {
  const ORG_A = '11111111-1111-4111-8111-111111111111';
  const ORG_B = '22222222-2222-4222-8222-222222222222';
  const CLIENT_A = '33333333-3333-4333-8333-333333333333';
  const USER_A = '44444444-4444-4444-8444-444444444444';
  const ACCOUNT_A = '55555555-5555-4555-8555-555555555555';

  const config = {
    get: jest.fn((key: string) => {
      const map: Record<string, string> = {
        SOCIAL_TOKEN_ENCRYPTION_KEY:
          '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        API_PUBLIC_URL: 'https://api.revisello.test',
        APP_WEB_URL: 'https://app.revisello.test',
      };
      return map[key];
    }),
  } as unknown as ConfigService<EnvConfig, true>;

  const tokenCrypto = new TokenCryptoService(config);

  function buildSetup() {
    const oauthStates = new Map<string, Record<string, unknown>>();
    const savedCredentials: Array<Record<string, unknown>> = [];

    const mockAdapter = {
      provider: SocialProvider.INSTAGRAM,
      supportsPkce: true,
      isConfigured: jest.fn(() => true),
      getAuthorizationUrl: jest.fn(({ state }: { state: string }) => `https://meta.test/oauth?state=${state}`),
      exchangeCodeForToken: jest.fn(async () => ({
        accessToken: 'ig-access-token-123',
        refreshToken: 'ig-refresh-token-123',
        tokenType: 'Bearer',
        expiresAt: new Date(Date.now() + 3600_000),
        grantedScopes: ['instagram_business_basic', 'instagram_business_content_publish'],
      })),
      refreshAccessToken: jest.fn(async () => ({
        accessToken: 'ig-refreshed-token-456',
        refreshToken: null,
        tokenType: 'Bearer',
        expiresAt: new Date(Date.now() + 7200_000),
        grantedScopes: ['instagram_business_basic', 'instagram_business_content_publish'],
      })),
      listAvailableAccounts: jest.fn(async () => [
        {
          externalAccountId: '17841400000001',
          accountType: SocialAccountType.INSTAGRAM_BUSINESS,
          username: 'cliente_oficial',
          displayName: 'Cliente Oficial',
          avatarUrl: null,
        },
      ]),
      validateContent: jest.fn(() => ({ valid: true, errors: [], warnings: [] })),
      publish: jest.fn(),
      getPublicationStatus: jest.fn(),
      disconnect: jest.fn(async () => undefined),
    } as unknown as jest.Mocked<SocialProviderAdapter>;

    const prisma = {
      client: {
        findFirst: jest.fn(({ where }: { where: { id: string; organizationId: string } }) =>
          Promise.resolve(
            where.id === CLIENT_A && where.organizationId === ORG_A ? { id: CLIENT_A } : null,
          ),
        ),
      },
      oAuthState: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const rec = { id: 'state-1', consumedAt: null, ...data };
          oauthStates.set(data['stateHash'] as string, rec);
          return Promise.resolve(rec);
        }),
        findUnique: jest.fn(({ where }: { where: { stateHash: string } }) =>
          Promise.resolve(oauthStates.get(where.stateHash) ?? null),
        ),
        update: jest.fn(({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          for (const rec of oauthStates.values()) {
            if (rec['id'] === where.id) Object.assign(rec, data);
          }
          return Promise.resolve({});
        }),
      },
      organizationMember: {
        findUnique: jest.fn(() =>
          Promise.resolve({ role: MemberRole.MANAGER, status: MemberStatus.ACTIVE }),
        ),
      },
      socialAccount: {
        findFirst: jest.fn(({ where }: { where: { id: string; organizationId: string } }) => {
          if (where.id === ACCOUNT_A && where.organizationId === ORG_A) {
            return Promise.resolve({
              id: ACCOUNT_A,
              organizationId: ORG_A,
              clientId: CLIENT_A,
              provider: SocialProvider.INSTAGRAM,
              accountType: SocialAccountType.INSTAGRAM_BUSINESS,
              externalAccountId: '17841400000001',
              displayName: 'Cliente Oficial',
              status: SocialAccountStatus.CONNECTED,
              metadata: {},
              credential: {
                encryptedAccessToken: tokenCrypto.encrypt('old-expiring-token'),
                encryptedRefreshToken: tokenCrypto.encrypt('refresh-token'),
                expiresAt: new Date(Date.now() + 60_000), // expires in 1 min (< 5 min buffer)
                refreshExpiresAt: null,
              },
            });
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn(async () => []),
        updateMany: jest.fn(async () => ({ count: 1 })),
        upsert: jest.fn(async () => ({ id: ACCOUNT_A })),
        update: jest.fn(async () => ({ id: ACCOUNT_A })),
      },
      socialCredential: {
        upsert: jest.fn(({ create }: { create: Record<string, unknown> }) => {
          savedCredentials.push(create);
          return Promise.resolve({});
        }),
        update: jest.fn(async () => ({})),
        deleteMany: jest.fn(async () => ({ count: 1 })),
      },
      activityLog: {
        create: jest.fn(async () => ({})),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
    } as unknown as PrismaService;

    const oauthStateService = new OAuthStateService(prisma, tokenCrypto);
    const registry = {
      get: jest.fn(() => mockAdapter),
      listSupported: jest.fn(() => [{ provider: SocialProvider.INSTAGRAM, configured: true }]),
    } as unknown as SocialProviderRegistry;

    const service = new SocialAccountsService(
      prisma,
      config,
      registry,
      oauthStateService,
      tokenCrypto,
    );

    return { service, prisma, mockAdapter, savedCredentials };
  }

  it('prevents Org B from starting OAuth for a client belonging to Org A', async () => {
    const { service } = buildSetup();

    await expect(
      service.startOAuth(ORG_B, USER_A, {
        clientId: CLIENT_A,
        provider: SocialProvider.INSTAGRAM,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('completes OAuth callback, encrypts tokens, and rejects state reuse', async () => {
    const { service, savedCredentials } = buildSetup();

    const started = await service.startOAuth(ORG_A, USER_A, {
      clientId: CLIENT_A,
      provider: SocialProvider.INSTAGRAM,
    });

    const stateParam = new URL(started.authorizationUrl).searchParams.get('state')!;
    const result = await service.handleOAuthCallback('instagram', {
      code: 'oauth-code-xyz',
      state: stateParam,
    });

    expect(result.connectedCount).toBe(1);
    expect(result.redirectUrl).toContain('social_status=connected');
    expect(savedCredentials[0]?.['encryptedAccessToken']).not.toBe('ig-access-token-123');
    expect(tokenCrypto.decrypt(savedCredentials[0]?.['encryptedAccessToken'] as string)).toBe(
      'ig-access-token-123',
    );

    // State cannot be replayed
    await expect(
      service.handleOAuthCallback('instagram', {
        code: 'oauth-code-xyz',
        state: stateParam,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects OAuth callback when member role is insufficient (VIEWER)', async () => {
    const { service, prisma } = buildSetup();

    const started = await service.startOAuth(ORG_A, USER_A, {
      clientId: CLIENT_A,
      provider: SocialProvider.INSTAGRAM,
    });
    const stateParam = new URL(started.authorizationUrl).searchParams.get('state')!;

    (prisma.organizationMember.findUnique as jest.Mock).mockResolvedValueOnce({
      role: MemberRole.VIEWER,
      status: MemberStatus.ACTIVE,
    });

    await expect(
      service.handleOAuthCallback('instagram', {
        code: 'oauth-code-xyz',
        state: stateParam,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('automatically refreshes expiring access token before publishing', async () => {
    const { service, mockAdapter, prisma } = buildSetup();

    const resolved = await service.getDecryptedAccessToken(ORG_A, ACCOUNT_A);

    expect(mockAdapter.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(resolved.accessToken).toBe('ig-refreshed-token-456');
    expect(prisma.socialCredential.update).toHaveBeenCalledTimes(1);
  });

  it('enforces cross-tenant isolation on disconnect', async () => {
    const { service } = buildSetup();
    await expect(service.disconnect(ORG_B, ACCOUNT_A, USER_A)).rejects.toThrow(NotFoundException);
  });
});
