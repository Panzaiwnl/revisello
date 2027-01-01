import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ContentType,
  MediaAssetKind,
  SocialAccountType,
  SocialProvider,
  SocialValidationResult,
  validateSocialContent,
} from '@revisello/shared';
import { EnvConfig } from '../../../../config/env';
import {
  AvailableSocialAccount,
  OAuthAuthorizationParams,
  OAuthTokenExchangeParams,
  OAuthTokenResult,
  SocialProviderAdapter,
  SocialProviderError,
  SocialPublicationStatusContext,
  SocialPublicationStatusResult,
  SocialPublishContext,
  SocialPublishResult,
} from '../../interfaces/social-provider.interface';

const INSTAGRAM_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'instagram_basic',
  'instagram_content_publish',
];

@Injectable()
export class InstagramProvider implements SocialProviderAdapter {
  readonly provider = SocialProvider.INSTAGRAM;
  readonly supportsPkce = false;

  constructor(private readonly config: ConfigService<EnvConfig, true>) {}

  private get graphVersion(): string {
    return this.config.get('META_GRAPH_API_VERSION', { infer: true });
  }

  private get graphBaseUrl(): string {
    return `https://graph.facebook.com/${this.graphVersion}`;
  }

  isConfigured(): boolean {
    return Boolean(
      this.config.get('META_APP_ID', { infer: true }) &&
        this.config.get('META_APP_SECRET', { infer: true }),
    );
  }

  getAuthorizationUrl(params: OAuthAuthorizationParams): string {
    const appId = this.config.get('META_APP_ID', { infer: true }) ?? '';
    const url = new URL(`https://www.facebook.com/${this.graphVersion}/dialog/oauth`);
    url.searchParams.set('client_id', appId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('state', params.state);
    url.searchParams.set('scope', INSTAGRAM_SCOPES.join(','));
    url.searchParams.set('response_type', 'code');
    return url.toString();
  }

  async exchangeCodeForToken(params: OAuthTokenExchangeParams): Promise<OAuthTokenResult> {
    const appId = this.config.get('META_APP_ID', { infer: true }) ?? '';
    const appSecret = this.config.get('META_APP_SECRET', { infer: true }) ?? '';

    const shortUrl = new URL(`${this.graphBaseUrl}/oauth/access_token`);
    shortUrl.searchParams.set('client_id', appId);
    shortUrl.searchParams.set('client_secret', appSecret);
    shortUrl.searchParams.set('redirect_uri', params.redirectUri);
    shortUrl.searchParams.set('code', params.code);

    const shortData = await this.requestJson<{ access_token: string; expires_in?: number }>(
      shortUrl.toString(),
    );

    const longUrl = new URL(`${this.graphBaseUrl}/oauth/access_token`);
    longUrl.searchParams.set('grant_type', 'fb_exchange_token');
    longUrl.searchParams.set('client_id', appId);
    longUrl.searchParams.set('client_secret', appSecret);
    longUrl.searchParams.set('fb_exchange_token', shortData.access_token);

    const longData = await this.requestJson<{ access_token: string; expires_in?: number }>(
      longUrl.toString(),
    );

    const expiresIn = longData.expires_in ?? shortData.expires_in ?? 5184000;
    return {
      accessToken: longData.access_token,
      refreshToken: null,
      tokenType: 'Bearer',
      expiresAt: new Date(Date.now() + expiresIn * 1000),
      grantedScopes: INSTAGRAM_SCOPES,
    };
  }

  async refreshAccessToken(params: {
    accessToken: string;
    refreshToken?: string | null;
  }): Promise<OAuthTokenResult | null> {
    if (!this.isConfigured()) {
      return null;
    }

    const appId = this.config.get('META_APP_ID', { infer: true }) ?? '';
    const appSecret = this.config.get('META_APP_SECRET', { infer: true }) ?? '';

    const url = new URL(`${this.graphBaseUrl}/oauth/access_token`);
    url.searchParams.set('grant_type', 'fb_exchange_token');
    url.searchParams.set('client_id', appId);
    url.searchParams.set('client_secret', appSecret);
    url.searchParams.set('fb_exchange_token', params.accessToken);

    const data = await this.requestJson<{ access_token: string; expires_in?: number }>(
      url.toString(),
    );

    return {
      accessToken: data.access_token,
      refreshToken: null,
      tokenType: 'Bearer',
      expiresAt: new Date(Date.now() + (data.expires_in ?? 5184000) * 1000),
      grantedScopes: INSTAGRAM_SCOPES,
    };
  }

  async listAvailableAccounts(accessToken: string): Promise<AvailableSocialAccount[]> {
    const url = new URL(`${this.graphBaseUrl}/me/accounts`);
    url.searchParams.set(
      'fields',
      'id,name,access_token,instagram_business_account{id,username,name,profile_picture_url}',
    );
    url.searchParams.set('access_token', accessToken);

    const data = await this.requestJson<{
      data?: Array<{
        id: string;
        name: string;
        access_token?: string;
        instagram_business_account?: {
          id: string;
          username?: string;
          name?: string;
          profile_picture_url?: string;
        };
      }>;
    }>(url.toString());

    const pages = data.data ?? [];
    const accounts: AvailableSocialAccount[] = [];
    for (const page of pages) {
      const ig = page.instagram_business_account;
      if (!ig?.id) {
        continue;
      }
      accounts.push({
        externalAccountId: ig.id,
        accountType: SocialAccountType.INSTAGRAM_BUSINESS,
        username: ig.username ?? null,
        displayName: ig.name || ig.username || page.name,
        avatarUrl: ig.profile_picture_url ?? null,
        accessToken: page.access_token ?? accessToken,
        metadata: { facebookPageId: page.id, facebookPageName: page.name },
      });
    }

    if (accounts.length === 0) {
      throw await this.buildNoAccountsError(accessToken, pages.length);
    }

    return accounts;
  }

  /**
   * Explains why Meta returned no Instagram account. Meta reuses the previous authorization when
   * reconnecting, so every message points to "Editar configurações".
   */
  private async buildNoAccountsError(
    accessToken: string,
    pageCount: number,
  ): Promise<SocialProviderError> {
    if (await this.hasMissingPermissions(accessToken)) {
      return new SocialProviderError(
        'Faltou liberar permissões na tela da Meta. Conecte de novo, clique em "Editar configurações" e mantenha todas ativas.',
        { code: 'INSTAGRAM_PERMISSIONS_MISSING' },
      );
    }
    if (pageCount === 0) {
      return new SocialProviderError(
        'Nenhuma Página do Facebook foi liberada. Crie uma Página, vincule o Instagram profissional a ela e conecte de novo em "Editar configurações".',
        { code: 'INSTAGRAM_NO_PAGES' },
      );
    }
    return new SocialProviderError(
      'A Página liberada não tem um Instagram profissional vinculado. Vincule a conta à Página e conecte de novo em "Editar configurações".',
      { code: 'INSTAGRAM_NOT_LINKED_TO_PAGE' },
    );
  }

  private async hasMissingPermissions(accessToken: string): Promise<boolean> {
    const url = new URL(`${this.graphBaseUrl}/me/permissions`);
    url.searchParams.set('access_token', accessToken);
    try {
      const { data } = await this.requestJson<{
        data?: Array<{ permission: string; status: string }>;
      }>(url.toString());
      if (!data) return false;
      const granted = new Set(
        data.filter((item) => item.status === 'granted').map((item) => item.permission),
      );
      return INSTAGRAM_SCOPES.some((scope) => !granted.has(scope));
    } catch {
      // Only refines the error message; the connection has already failed at this point.
      return false;
    }
  }

  validateContent(params: {
    contentType: ContentType;
    caption: string;
    media: Array<{
      kind: MediaAssetKind;
      mimeType: string;
      sizeBytes: number;
      width?: number | null;
      height?: number | null;
      durationSeconds?: number | null;
    }>;
  }): SocialValidationResult {
    return validateSocialContent({
      provider: this.provider,
      contentType: params.contentType,
      caption: params.caption,
      media: params.media,
    });
  }

  private buildCaption(caption: string, hashtags: string[]): string {
    const tags = hashtags
      .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
      .join(' ')
      .trim();
    return [caption.trim(), tags].filter(Boolean).join('\n\n');
  }

  async publish(context: SocialPublishContext): Promise<SocialPublishResult> {
    const fullCaption = this.buildCaption(context.caption, context.hashtags);
    let containerId = context.existingContainerId ?? null;

    if (!containerId) {
      if (context.contentType === ContentType.CAROUSEL || context.media.length > 1) {
        const childIds: string[] = [];
        for (const item of context.media.slice(0, 10)) {
          const childPayload: Record<string, string> = {
            is_carousel_item: 'true',
            access_token: context.accessToken,
          };
          if (item.kind === MediaAssetKind.VIDEO) {
            childPayload['media_type'] = 'VIDEO';
            childPayload['video_url'] = item.signedUrl;
          } else {
            childPayload['image_url'] = item.signedUrl;
          }

          const childRes = await this.postForm<{ id: string }>(
            `${this.graphBaseUrl}/${context.externalAccountId}/media`,
            childPayload,
          );
          childIds.push(childRes.id);
        }

        const parentRes = await this.postForm<{ id: string }>(
          `${this.graphBaseUrl}/${context.externalAccountId}/media`,
          {
            media_type: 'CAROUSEL',
            children: childIds.join(','),
            caption: fullCaption,
            access_token: context.accessToken,
          },
        );
        containerId = parentRes.id;
      } else {
        const mediaItem = context.media[0];
        if (!mediaItem) {
          throw new SocialProviderError('Nenhuma mídia disponível para publicar no Instagram.', {
            code: 'IG_MISSING_MEDIA',
            retryable: false,
          });
        }

        const payload: Record<string, string> = {
          access_token: context.accessToken,
        };

        if (context.contentType === ContentType.STORIES) {
          payload['media_type'] = 'STORIES';
          if (mediaItem.kind === MediaAssetKind.VIDEO) {
            payload['video_url'] = mediaItem.signedUrl;
          } else {
            payload['image_url'] = mediaItem.signedUrl;
          }
        } else if (
          context.contentType === ContentType.REELS ||
          mediaItem.kind === MediaAssetKind.VIDEO
        ) {
          payload['media_type'] = 'REELS';
          payload['video_url'] = mediaItem.signedUrl;
          if (fullCaption) {
            payload['caption'] = fullCaption;
          }
        } else {
          payload['image_url'] = mediaItem.signedUrl;
          if (fullCaption) {
            payload['caption'] = fullCaption;
          }
        }

        const containerRes = await this.postForm<{ id: string }>(
          `${this.graphBaseUrl}/${context.externalAccountId}/media`,
          payload,
        );
        containerId = containerRes.id;
      }
    }

    const containerStatus = await this.checkContainerStatus(containerId, context.accessToken);
    if (containerStatus === 'IN_PROGRESS') {
      return {
        status: 'PROCESSING',
        externalContainerId: containerId,
      };
    }

    if (containerStatus === 'ERROR' || containerStatus === 'EXPIRED') {
      throw new SocialProviderError(
        `Processamento de mídia no Instagram falhou (${containerStatus}).`,
        {
          code: `IG_CONTAINER_${containerStatus}`,
          retryable: containerStatus === 'ERROR',
        },
      );
    }

    const publishRes = await this.postForm<{ id: string }>(
      `${this.graphBaseUrl}/${context.externalAccountId}/media_publish`,
      {
        creation_id: containerId,
        access_token: context.accessToken,
      },
    );

    const permalink = await this.fetchPermalink(publishRes.id, context.accessToken);

    return {
      status: 'PUBLISHED',
      externalContainerId: containerId,
      externalPostId: publishRes.id,
      externalPostUrl: permalink,
      rawResponse: { id: publishRes.id, permalink },
    };
  }

  async getPublicationStatus(
    context: SocialPublicationStatusContext,
  ): Promise<SocialPublicationStatusResult> {
    if (context.externalPostId) {
      const permalink = await this.fetchPermalink(context.externalPostId, context.accessToken);
      return {
        status: 'PUBLISHED',
        externalPostId: context.externalPostId,
        externalPostUrl: permalink,
      };
    }

    if (!context.externalContainerId) {
      return {
        status: 'FAILED',
        errorCode: 'IG_NO_CONTAINER',
        errorMessage: 'Nenhum container encontrado para reconciliação no Instagram.',
      };
    }

    const status = await this.checkContainerStatus(
      context.externalContainerId,
      context.accessToken,
    );

    if (status === 'IN_PROGRESS') {
      return { status: 'PROCESSING' };
    }

    if (status === 'FINISHED' || status === 'PUBLISHED') {
      const publishRes = await this.postForm<{ id: string }>(
        `${this.graphBaseUrl}/${context.externalAccountId}/media_publish`,
        {
          creation_id: context.externalContainerId,
          access_token: context.accessToken,
        },
      );
      const permalink = await this.fetchPermalink(publishRes.id, context.accessToken);
      return {
        status: 'PUBLISHED',
        externalPostId: publishRes.id,
        externalPostUrl: permalink,
      };
    }

    return {
      status: 'FAILED',
      errorCode: `IG_CONTAINER_${status}`,
      errorMessage: `Container do Instagram retornou status ${status}.`,
    };
  }

  async disconnect(params: { accessToken: string; externalAccountId: string }): Promise<void> {
    try {
      const url = new URL(`${this.graphBaseUrl}/me/permissions`);
      url.searchParams.set('access_token', params.accessToken);
      await fetch(url.toString(), { method: 'DELETE', signal: AbortSignal.timeout(8000) });
    } catch {
      // Best-effort revocation; local credentials are always deleted
    }
  }

  private async checkContainerStatus(containerId: string, accessToken: string): Promise<string> {
    const url = new URL(`${this.graphBaseUrl}/${containerId}`);
    url.searchParams.set('fields', 'status_code');
    url.searchParams.set('access_token', accessToken);

    const data = await this.requestJson<{ status_code?: string }>(url.toString());
    return data.status_code ?? 'FINISHED';
  }

  private async fetchPermalink(mediaId: string, accessToken: string): Promise<string | null> {
    try {
      const url = new URL(`${this.graphBaseUrl}/${mediaId}`);
      url.searchParams.set('fields', 'permalink');
      url.searchParams.set('access_token', accessToken);
      const data = await this.requestJson<{ permalink?: string }>(url.toString());
      return data.permalink ?? null;
    } catch {
      return null;
    }
  }

  private async postForm<T>(url: string, body: Record<string, string>): Promise<T> {
    return this.requestJson<T>(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body).toString(),
    });
  }

  private async requestJson<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(25000),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || json['error']) {
      const errObj = (json['error'] ?? {}) as Record<string, unknown>;
      const code = String(errObj['code'] ?? response.status);
      const message =
        typeof errObj['message'] === 'string'
          ? errObj['message']
          : `Erro na API do Instagram (HTTP ${response.status}).`;
      const isRateLimit = response.status === 429 || code === '4' || code === '17' || code === '32';
      const isTokenError = response.status === 401 || code === '190';
      const retryAfter = Number(response.headers.get('retry-after') ?? 0) || undefined;

      throw new SocialProviderError(message, {
        code: `META_${code}`,
        httpStatus: response.status,
        retryable: isRateLimit || response.status >= 500,
        rateLimited: isRateLimit,
        retryAfterSeconds: retryAfter,
        tokenExpiredOrRevoked: isTokenError,
        providerResponse: { code, type: errObj['type'], subcode: errObj['error_subcode'] },
      });
    }

    return json as T;
  }
}
