import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import {
  ACTIVE_SOCIAL_PROVIDERS,
  hasMinimumRole,
  MemberRole,
  MemberStatus,
  SocialAccountStatus,
  SocialProvider,
  UPCOMING_SOCIAL_PROVIDERS,
} from '@revisello/shared';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { EnvConfig } from '../../../config/env';
import {
  ListSocialAccountsQueryDto,
  OAuthCallbackQueryDto,
  StartOAuthDto,
} from '../dto/social-integration.dto';
import { SocialProviderError } from '../interfaces/social-provider.interface';
import { OAuthStateService } from './oauth-state.service';
import { SocialProviderRegistry } from './social-provider.registry';
import { TokenCryptoService } from './token-crypto.service';

const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

@Injectable()
export class SocialAccountsService {
  private readonly logger = new Logger(SocialAccountsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<EnvConfig, true>,
    private readonly registry: SocialProviderRegistry,
    private readonly oauthStateService: OAuthStateService,
    private readonly tokenCrypto: TokenCryptoService,
  ) {}

  listProviders() {
    const registered = new Map(
      this.registry.listSupported().map((item) => [item.provider, item.configured]),
    );

    return {
      active: ACTIVE_SOCIAL_PROVIDERS.map((provider) => ({
        provider,
        configured: registered.get(provider) ?? false,
        available: true,
      })),
      upcoming: UPCOMING_SOCIAL_PROVIDERS.map((provider) => ({
        provider,
        configured: false,
        available: false,
      })),
    };
  }

  async listAccounts(organizationId: string, query: ListSocialAccountsQueryDto) {
    if (query.clientId) {
      const client = await this.prisma.client.findFirst({
        where: { id: query.clientId, organizationId },
        select: { id: true },
      });
      if (!client) {
        throw new NotFoundException({
          code: 'CLIENT_NOT_FOUND',
          message: 'Cliente não encontrado nesta organização.',
        });
      }
    }

    const accounts = await this.prisma.socialAccount.findMany({
      where: {
        organizationId,
        ...(query.clientId ? { clientId: query.clientId } : {}),
        ...(query.provider ? { provider: query.provider } : {}),
        status: { not: SocialAccountStatus.DISCONNECTED },
      },
      select: {
        id: true,
        organizationId: true,
        clientId: true,
        provider: true,
        accountType: true,
        externalAccountId: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        status: true,
        grantedScopes: true,
        metadata: true,
        lastError: true,
        createdAt: true,
        updatedAt: true,
        credential: {
          select: {
            expiresAt: true,
            lastRefreshedAt: true,
          },
        },
      },
      orderBy: [{ provider: 'asc' }, { displayName: 'asc' }],
    });

    return {
      data: accounts.map((acc) => ({
        id: acc.id,
        organizationId: acc.organizationId,
        clientId: acc.clientId,
        provider: acc.provider,
        accountType: acc.accountType,
        externalAccountId: acc.externalAccountId,
        username: acc.username,
        displayName: acc.displayName,
        avatarUrl: acc.avatarUrl,
        status: acc.status,
        grantedScopes: acc.grantedScopes,
        metadata: acc.metadata,
        lastError: acc.lastError,
        tokenExpiresAt: acc.credential?.expiresAt ?? null,
        lastRefreshedAt: acc.credential?.lastRefreshedAt ?? null,
        createdAt: acc.createdAt,
        updatedAt: acc.updatedAt,
      })),
    };
  }

  private getCallbackUri(provider: SocialProvider): string {
    const apiBase = this.config.get('API_PUBLIC_URL', { infer: true }).replace(/\/+$/, '');
    return `${apiBase}/api/v1/social-integrations/callback/${provider.toLowerCase()}`;
  }

  private sanitizeRedirectPath(redirectPath: string | undefined, clientId: string): string {
    if (redirectPath && redirectPath.startsWith('/app/') && !redirectPath.includes('//')) {
      return redirectPath;
    }
    return `/app/clients/${clientId}`;
  }

  async startOAuth(organizationId: string, userId: string, dto: StartOAuthDto) {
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

    const adapter = this.registry.get(dto.provider);
    if (!adapter.isConfigured()) {
      throw new UnprocessableEntityException({
        code: 'PROVIDER_NOT_CONFIGURED',
        message: `As credenciais OAuth do provedor ${dto.provider} ainda não estão configuradas no servidor.`,
      });
    }

    const redirectPath = this.sanitizeRedirectPath(dto.redirectPath, dto.clientId);
    const { state, codeChallenge, expiresAt } = await this.oauthStateService.create({
      organizationId,
      clientId: dto.clientId,
      userId,
      provider: dto.provider,
      usePkce: adapter.supportsPkce,
      redirectPath,
    });

    const redirectUri = this.getCallbackUri(dto.provider);
    const authorizationUrl = adapter.getAuthorizationUrl({
      state,
      redirectUri,
      codeChallenge,
    });

    return {
      provider: dto.provider,
      authorizationUrl,
      expiresAt,
    };
  }

  async handleOAuthCallback(
    rawProvider: string,
    query: OAuthCallbackQueryDto,
  ): Promise<{ redirectUrl: string; connectedCount: number }> {
    const appWebUrl = this.config.get('APP_WEB_URL', { infer: true }).replace(/\/+$/, '');
    const provider = rawProvider.toUpperCase() as SocialProvider;

    if (!Object.values(SocialProvider).includes(provider)) {
      throw new BadRequestException({
        code: 'INVALID_SOCIAL_PROVIDER',
        message: 'Provedor social inválido no callback OAuth.',
      });
    }

    if (query.error) {
      const reason = query.error_description || query.error;
      this.logger.warn(`OAuth callback denied for ${provider}: ${reason}`);
      const fallbackUrl = new URL(`${appWebUrl}/app/clients`);
      fallbackUrl.searchParams.set('social_status', 'error');
      fallbackUrl.searchParams.set('social_provider', provider);
      fallbackUrl.searchParams.set('social_message', reason.slice(0, 180));
      return { redirectUrl: fallbackUrl.toString(), connectedCount: 0 };
    }

    if (!query.state || !query.code) {
      throw new BadRequestException({
        code: 'MISSING_OAUTH_PARAMS',
        message: 'Parâmetros code e state são obrigatórios no callback OAuth.',
      });
    }

    const consumed = await this.oauthStateService.consume(query.state, provider);

    // Re-verify active membership & role to prevent privilege escalation or org/client tampering
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_profileId: {
          organizationId: consumed.organizationId,
          profileId: consumed.userId,
        },
      },
      select: { role: true, status: true },
    });

    if (
      !membership ||
      membership.status !== MemberStatus.ACTIVE ||
      !hasMinimumRole(membership.role as MemberRole, MemberRole.MANAGER)
    ) {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_ROLE_FOR_OAUTH',
        message: 'Você não possui permissão ativa para conectar contas sociais nesta organização.',
      });
    }

    const client = await this.prisma.client.findFirst({
      where: { id: consumed.clientId, organizationId: consumed.organizationId },
      select: { id: true },
    });
    if (!client) {
      throw new NotFoundException({
        code: 'CLIENT_NOT_FOUND',
        message: 'Cliente associado à sessão OAuth não foi encontrado.',
      });
    }

    const adapter = this.registry.get(provider);
    const redirectUri = this.getCallbackUri(provider);
    const targetPath = this.sanitizeRedirectPath(consumed.redirectPath ?? undefined, consumed.clientId);

    try {
      const tokenResult = await adapter.exchangeCodeForToken({
        code: query.code,
        redirectUri,
        codeVerifier: consumed.codeVerifier,
      });

      const availableAccounts = await adapter.listAvailableAccounts(tokenResult.accessToken);
      if (availableAccounts.length === 0) {
        const url = new URL(`${appWebUrl}${targetPath}`);
        url.searchParams.set('tab', 'social');
        url.searchParams.set('social_status', 'error');
        url.searchParams.set('social_provider', provider);
        url.searchParams.set(
          'social_message',
          'Nenhuma conta elegível foi encontrada. Verifique se a conta é profissional ou se você é administrador da página.',
        );
        return { redirectUrl: url.toString(), connectedCount: 0 };
      }

      for (const account of availableAccounts) {
        const effectiveAccessToken = account.accessToken ?? tokenResult.accessToken;
        const encryptedAccessToken = this.tokenCrypto.encrypt(effectiveAccessToken);
        const encryptedRefreshToken = tokenResult.refreshToken
          ? this.tokenCrypto.encrypt(tokenResult.refreshToken)
          : null;

        await this.prisma.$transaction(async (tx) => {
          const savedAccount = await tx.socialAccount.upsert({
            where: {
              organizationId_clientId_provider_externalAccountId: {
                organizationId: consumed.organizationId,
                clientId: consumed.clientId,
                provider,
                externalAccountId: account.externalAccountId,
              },
            },
            create: {
              organizationId: consumed.organizationId,
              clientId: consumed.clientId,
              provider,
              accountType: account.accountType,
              externalAccountId: account.externalAccountId,
              username: account.username ?? null,
              displayName: account.displayName,
              avatarUrl: account.avatarUrl ?? null,
              status: SocialAccountStatus.CONNECTED,
              grantedScopes: tokenResult.grantedScopes,
              metadata: (account.metadata ?? {}) as Prisma.InputJsonValue,
              connectedById: consumed.userId,
              lastError: null,
              disconnectedAt: null,
            },
            update: {
              accountType: account.accountType,
              username: account.username ?? null,
              displayName: account.displayName,
              avatarUrl: account.avatarUrl ?? null,
              status: SocialAccountStatus.CONNECTED,
              grantedScopes: tokenResult.grantedScopes,
              metadata: (account.metadata ?? {}) as Prisma.InputJsonValue,
              connectedById: consumed.userId,
              lastError: null,
              disconnectedAt: null,
            },
          });

          await tx.socialCredential.upsert({
            where: { socialAccountId: savedAccount.id },
            create: {
              organizationId: consumed.organizationId,
              socialAccountId: savedAccount.id,
              encryptedAccessToken,
              encryptedRefreshToken,
              tokenType: tokenResult.tokenType ?? 'Bearer',
              expiresAt: account.tokenExpiresAt ?? tokenResult.expiresAt ?? null,
              refreshExpiresAt: tokenResult.refreshExpiresAt ?? null,
              lastRefreshedAt: new Date(),
            },
            update: {
              encryptedAccessToken,
              encryptedRefreshToken,
              tokenType: tokenResult.tokenType ?? 'Bearer',
              expiresAt: account.tokenExpiresAt ?? tokenResult.expiresAt ?? null,
              refreshExpiresAt: tokenResult.refreshExpiresAt ?? null,
              lastRefreshedAt: new Date(),
            },
          });

          await tx.activityLog.create({
            data: {
              organizationId: consumed.organizationId,
              actorProfileId: consumed.userId,
              action: 'SOCIAL_ACCOUNT_CONNECTED',
              entityType: 'SocialAccount',
              entityId: savedAccount.id,
              metadata: {
                provider,
                clientId: consumed.clientId,
                displayName: account.displayName,
              },
            },
          });
        });
      }

      const url = new URL(`${appWebUrl}${targetPath}`);
      url.searchParams.set('tab', 'social');
      url.searchParams.set('social_status', 'connected');
      url.searchParams.set('social_provider', provider);
      url.searchParams.set('social_count', String(availableAccounts.length));
      return { redirectUrl: url.toString(), connectedCount: availableAccounts.length };
    } catch (err) {
      const message =
        err instanceof SocialProviderError || err instanceof Error
          ? err.message
          : 'Erro inesperado ao concluir autorização OAuth.';
      this.logger.warn(`OAuth callback failed for ${provider}: ${message}`);
      const url = new URL(`${appWebUrl}${targetPath}`);
      url.searchParams.set('tab', 'social');
      url.searchParams.set('social_status', 'error');
      url.searchParams.set('social_provider', provider);
      url.searchParams.set('social_message', message.slice(0, 180));
      return { redirectUrl: url.toString(), connectedCount: 0 };
    }
  }

  async getDecryptedAccessToken(
    organizationId: string,
    socialAccountId: string,
  ): Promise<{ accessToken: string; account: { id: string; provider: SocialProvider; externalAccountId: string; accountType: string; metadata: Prisma.JsonValue } }> {
    const account = await this.prisma.socialAccount.findFirst({
      where: { id: socialAccountId, organizationId },
      include: { credential: true },
    });

    if (!account || !account.credential) {
      throw new NotFoundException({
        code: 'SOCIAL_ACCOUNT_NOT_FOUND',
        message: 'Conta social ou credencial não encontrada nesta organização.',
      });
    }

    if (account.status !== SocialAccountStatus.CONNECTED) {
      throw new UnprocessableEntityException({
        code: 'SOCIAL_ACCOUNT_UNAVAILABLE',
        message: `A conta "${account.displayName}" está com status ${account.status}. Reconecte antes de publicar.`,
      });
    }

    let accessToken = this.tokenCrypto.decrypt(account.credential.encryptedAccessToken);
    const refreshToken = account.credential.encryptedRefreshToken
      ? this.tokenCrypto.decrypt(account.credential.encryptedRefreshToken)
      : null;

    const expiresAt = account.credential.expiresAt;
    const needsRefresh =
      expiresAt !== null && expiresAt.getTime() - Date.now() <= TOKEN_REFRESH_BUFFER_MS;

    if (needsRefresh) {
      const adapter = this.registry.get(account.provider as SocialProvider);
      try {
        const refreshed = await adapter.refreshAccessToken({ accessToken, refreshToken });
        if (refreshed) {
          accessToken = refreshed.accessToken;
          await this.prisma.socialCredential.update({
            where: { socialAccountId: account.id },
            data: {
              encryptedAccessToken: this.tokenCrypto.encrypt(refreshed.accessToken),
              ...(refreshed.refreshToken
                ? { encryptedRefreshToken: this.tokenCrypto.encrypt(refreshed.refreshToken) }
                : {}),
              expiresAt: refreshed.expiresAt ?? expiresAt,
              refreshExpiresAt: refreshed.refreshExpiresAt ?? account.credential.refreshExpiresAt,
              lastRefreshedAt: new Date(),
            },
          });
        } else if (expiresAt.getTime() <= Date.now()) {
          await this.markAccountStatus(
            organizationId,
            account.id,
            SocialAccountStatus.EXPIRED,
            'Token expirado. É necessário reconectar a conta social.',
          );
          throw new UnprocessableEntityException({
            code: 'SOCIAL_TOKEN_EXPIRED',
            message: `O token da conta "${account.displayName}" expirou. Reconecte a conta.`,
          });
        }
      } catch (err) {
        if (err instanceof UnprocessableEntityException) {
          throw err;
        }
        await this.markAccountStatus(
          organizationId,
          account.id,
          SocialAccountStatus.EXPIRED,
          'Falha ao renovar token de acesso. Reconecte a conta.',
        );
        throw new UnprocessableEntityException({
          code: 'SOCIAL_TOKEN_REFRESH_FAILED',
          message: `Não foi possível renovar o token da conta "${account.displayName}". Reconecte a conta.`,
        });
      }
    }

    return {
      accessToken,
      account: {
        id: account.id,
        provider: account.provider as SocialProvider,
        externalAccountId: account.externalAccountId,
        accountType: account.accountType,
        metadata: account.metadata,
      },
    };
  }

  async markAccountStatus(
    organizationId: string,
    socialAccountId: string,
    status: SocialAccountStatus,
    lastError: string | null,
  ): Promise<void> {
    await this.prisma.socialAccount.updateMany({
      where: { id: socialAccountId, organizationId },
      data: { status, lastError },
    });
  }

  async disconnect(organizationId: string, socialAccountId: string, actorProfileId: string) {
    const account = await this.prisma.socialAccount.findFirst({
      where: { id: socialAccountId, organizationId },
      include: { credential: true },
    });

    if (!account) {
      throw new NotFoundException({
        code: 'SOCIAL_ACCOUNT_NOT_FOUND',
        message: 'Conta social não encontrada nesta organização.',
      });
    }

    if (account.credential) {
      try {
        const adapter = this.registry.get(account.provider as SocialProvider);
        const accessToken = this.tokenCrypto.decrypt(account.credential.encryptedAccessToken);
        await adapter.disconnect({
          accessToken,
          externalAccountId: account.externalAccountId,
        });
      } catch (err) {
        this.logger.warn(
          `Provider disconnect warning for account ${account.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.socialCredential.deleteMany({
        where: { socialAccountId: account.id, organizationId },
      });

      await tx.socialAccount.update({
        where: { id: account.id },
        data: {
          status: SocialAccountStatus.DISCONNECTED,
          disconnectedAt: new Date(),
          lastError: null,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId,
          actorProfileId,
          action: 'SOCIAL_ACCOUNT_DISCONNECTED',
          entityType: 'SocialAccount',
          entityId: account.id,
          metadata: {
            provider: account.provider,
            clientId: account.clientId,
            displayName: account.displayName,
          },
        },
      });
    });

    return { disconnected: true, id: account.id };
  }
}
