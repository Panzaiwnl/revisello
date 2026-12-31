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

const FACEBOOK_SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'];

@Injectable()
export class FacebookProvider implements SocialProviderAdapter {
  readonly provider = SocialProvider.FACEBOOK;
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
    url.searchParams.set('scope', FACEBOOK_SCOPES.join(','));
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

    return {
      accessToken: longData.access_token,
      refreshToken: null,
      tokenType: 'Bearer',
      expiresAt: new Date(Date.now() + (longData.expires_in ?? 5184000) * 1000),
      grantedScopes: FACEBOOK_SCOPES,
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
      grantedScopes: FACEBOOK_SCOPES,
    };
  }

  async listAvailableAccounts(accessToken: string): Promise<AvailableSocialAccount[]> {
    const url = new URL(`${this.graphBaseUrl}/me/accounts`);
    url.searchParams.set('fields', 'id,name,username,access_token,picture{url}');
    url.searchParams.set('access_token', accessToken);

    const data = await this.requestJson<{
      data?: Array<{
        id: string;
        name: string;
        username?: string;
        access_token?: string;
        picture?: { data?: { url?: string } };
      }>;
    }>(url.toString());

    return (data.data ?? [])
      .filter((page) => Boolean(page.id && page.access_token))
      .map((page) => ({
        externalAccountId: page.id,
        accountType: SocialAccountType.FACEBOOK_PAGE,
        username: page.username ?? null,
        displayName: page.name,
        avatarUrl: page.picture?.data?.url ?? null,
        accessToken: page.access_token!,
        // Page tokens derived from long-lived user tokens do not expire automatically
        tokenExpiresAt: null,
        metadata: { pageId: page.id },
      }));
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

  private buildMessage(caption: string, hashtags: string[]): string {
    const tags = hashtags
      .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
      .join(' ')
      .trim();
    return [caption.trim(), tags].filter(Boolean).join('\n\n');
  }

  async publish(context: SocialPublishContext): Promise<SocialPublishResult> {
    const message = this.buildMessage(context.caption, context.hashtags);
    const videos = context.media.filter((m) => m.kind === MediaAssetKind.VIDEO);
    const images = context.media.filter((m) => m.kind === MediaAssetKind.IMAGE);

    if (videos.length === 1) {
      const video = videos[0]!;
      const res = await this.postForm<{ id: string }>(
        `${this.graphBaseUrl}/${context.externalAccountId}/videos`,
        {
          file_url: video.signedUrl,
          description: message,
          access_token: context.accessToken,
        },
      );

      return {
        status: 'PUBLISHED',
        externalPostId: res.id,
        externalPostUrl: `https://www.facebook.com/${res.id}`,
        rawResponse: { id: res.id },
      };
    }

    if (images.length === 1) {
      const image = images[0]!;
      const res = await this.postForm<{ id: string; post_id?: string }>(
        `${this.graphBaseUrl}/${context.externalAccountId}/photos`,
        {
          url: image.signedUrl,
          caption: message,
          published: 'true',
          access_token: context.accessToken,
        },
      );
      const postId = res.post_id ?? res.id;
      return {
        status: 'PUBLISHED',
        externalPostId: postId,
        externalPostUrl: `https://www.facebook.com/${postId}`,
        rawResponse: { id: res.id, post_id: res.post_id },
      };
    }

    if (images.length > 1) {
      const attachedIds: string[] = [];
      for (const image of images) {
        const uploaded = await this.postForm<{ id: string }>(
          `${this.graphBaseUrl}/${context.externalAccountId}/photos`,
          {
            url: image.signedUrl,
            published: 'false',
            access_token: context.accessToken,
          },
        );
        attachedIds.push(uploaded.id);
      }

      const feedBody: Record<string, string> = {
        message,
        access_token: context.accessToken,
      };
      attachedIds.forEach((id, idx) => {
        feedBody[`attached_media[${idx}]`] = JSON.stringify({ media_fbid: id });
      });

      const res = await this.postForm<{ id: string }>(
        `${this.graphBaseUrl}/${context.externalAccountId}/feed`,
        feedBody,
      );

      return {
        status: 'PUBLISHED',
        externalPostId: res.id,
        externalPostUrl: `https://www.facebook.com/${res.id}`,
        rawResponse: { id: res.id },
      };
    }

    const res = await this.postForm<{ id: string }>(
      `${this.graphBaseUrl}/${context.externalAccountId}/feed`,
      {
        message,
        access_token: context.accessToken,
      },
    );

    return {
      status: 'PUBLISHED',
      externalPostId: res.id,
      externalPostUrl: `https://www.facebook.com/${res.id}`,
      rawResponse: { id: res.id },
    };
  }

  async getPublicationStatus(
    context: SocialPublicationStatusContext,
  ): Promise<SocialPublicationStatusResult> {
    if (!context.externalPostId) {
      return {
        status: 'FAILED',
        errorCode: 'FB_NO_POST_ID',
        errorMessage: 'Nenhum identificador de post do Facebook disponível para consulta.',
      };
    }

    const url = new URL(`${this.graphBaseUrl}/${context.externalPostId}`);
    url.searchParams.set('fields', 'id,permalink_url');
    url.searchParams.set('access_token', context.accessToken);

    const data = await this.requestJson<{ id: string; permalink_url?: string }>(url.toString());
    return {
      status: 'PUBLISHED',
      externalPostId: data.id,
      externalPostUrl: data.permalink_url ?? `https://www.facebook.com/${data.id}`,
    };
  }

  async disconnect(params: { accessToken: string; externalAccountId: string }): Promise<void> {
    try {
      const url = new URL(`${this.graphBaseUrl}/me/permissions`);
      url.searchParams.set('access_token', params.accessToken);
      await fetch(url.toString(), { method: 'DELETE', signal: AbortSignal.timeout(8000) });
    } catch {
      // Best-effort revocation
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
          : `Erro na API do Facebook (HTTP ${response.status}).`;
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
