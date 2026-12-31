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
  ResolvedMediaItem,
  SocialProviderAdapter,
  SocialProviderError,
  SocialPublicationStatusContext,
  SocialPublicationStatusResult,
  SocialPublishContext,
  SocialPublishResult,
} from '../../interfaces/social-provider.interface';

const LINKEDIN_SCOPES = [
  'openid',
  'profile',
  'w_member_social',
  'w_organization_social',
  'r_organization_social',
  'rw_organization_admin',
];

@Injectable()
export class LinkedInProvider implements SocialProviderAdapter {
  readonly provider = SocialProvider.LINKEDIN;
  readonly supportsPkce = false;

  constructor(private readonly config: ConfigService<EnvConfig, true>) {}

  private get apiVersion(): string {
    return this.config.get('LINKEDIN_API_VERSION', { infer: true });
  }

  private restHeaders(accessToken: string, extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Bearer ${accessToken}`,
      'LinkedIn-Version': this.apiVersion,
      'X-Restli-Protocol-Version': '2.0.0',
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  isConfigured(): boolean {
    return Boolean(
      this.config.get('LINKEDIN_CLIENT_ID', { infer: true }) &&
        this.config.get('LINKEDIN_CLIENT_SECRET', { infer: true }),
    );
  }

  getAuthorizationUrl(params: OAuthAuthorizationParams): string {
    const clientId = this.config.get('LINKEDIN_CLIENT_ID', { infer: true }) ?? '';
    const url = new URL('https://www.linkedin.com/oauth/v2/authorization');
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('state', params.state);
    url.searchParams.set('scope', LINKEDIN_SCOPES.join(' '));
    return url.toString();
  }

  async exchangeCodeForToken(params: OAuthTokenExchangeParams): Promise<OAuthTokenResult> {
    const clientId = this.config.get('LINKEDIN_CLIENT_ID', { infer: true }) ?? '';
    const clientSecret = this.config.get('LINKEDIN_CLIENT_SECRET', { infer: true }) ?? '';

    const response = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: params.code,
        redirect_uri: params.redirectUri,
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
      signal: AbortSignal.timeout(20000),
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || typeof data['access_token'] !== 'string') {
      throw new SocialProviderError(
        typeof data['error_description'] === 'string'
          ? data['error_description']
          : 'Falha ao trocar código OAuth no LinkedIn.',
        {
          code: String(data['error'] ?? `LINKEDIN_${response.status}`),
          httpStatus: response.status,
          retryable: response.status >= 500,
        },
      );
    }

    const expiresIn = typeof data['expires_in'] === 'number' ? data['expires_in'] : 5184000;
    const refreshExpiresIn =
      typeof data['refresh_token_expires_in'] === 'number'
        ? data['refresh_token_expires_in']
        : undefined;
    const scopeStr = typeof data['scope'] === 'string' ? data['scope'] : '';

    return {
      accessToken: data['access_token'],
      refreshToken: typeof data['refresh_token'] === 'string' ? data['refresh_token'] : null,
      tokenType: 'Bearer',
      expiresAt: new Date(Date.now() + expiresIn * 1000),
      refreshExpiresAt: refreshExpiresIn ? new Date(Date.now() + refreshExpiresIn * 1000) : null,
      grantedScopes: scopeStr ? scopeStr.split(/[\s,]+/).filter(Boolean) : LINKEDIN_SCOPES,
    };
  }

  async refreshAccessToken(params: {
    accessToken: string;
    refreshToken?: string | null;
  }): Promise<OAuthTokenResult | null> {
    if (!this.isConfigured() || !params.refreshToken) {
      return null;
    }

    const clientId = this.config.get('LINKEDIN_CLIENT_ID', { infer: true }) ?? '';
    const clientSecret = this.config.get('LINKEDIN_CLIENT_SECRET', { infer: true }) ?? '';

    const response = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: params.refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
      signal: AbortSignal.timeout(20000),
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || typeof data['access_token'] !== 'string') {
      return null;
    }

    const expiresIn = typeof data['expires_in'] === 'number' ? data['expires_in'] : 5184000;
    return {
      accessToken: data['access_token'],
      refreshToken:
        typeof data['refresh_token'] === 'string' ? data['refresh_token'] : params.refreshToken,
      tokenType: 'Bearer',
      expiresAt: new Date(Date.now() + expiresIn * 1000),
      grantedScopes: LINKEDIN_SCOPES,
    };
  }

  async listAvailableAccounts(accessToken: string): Promise<AvailableSocialAccount[]> {
    const accounts: AvailableSocialAccount[] = [];

    // 1. Personal profile (OpenID Connect userinfo)
    const userInfo = await this.requestJson<{
      sub?: string;
      name?: string;
      picture?: string;
    }>('https://api.linkedin.com/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (userInfo.sub) {
      accounts.push({
        externalAccountId: `urn:li:person:${userInfo.sub}`,
        accountType: SocialAccountType.LINKEDIN_PERSON,
        username: null,
        displayName: userInfo.name || 'Perfil LinkedIn',
        avatarUrl: userInfo.picture ?? null,
        metadata: { authorUrn: `urn:li:person:${userInfo.sub}` },
      });
    }

    // 2. Administered Company Pages (Community Management API — optional if app only has Share on LinkedIn)
    try {
      const acls = await this.requestJson<{
        elements?: Array<{
          organization?: string;
          role?: string;
          state?: string;
        }>;
      }>('https://api.linkedin.com/rest/organizationAcls?q=roleAssignee&state=APPROVED', {
        headers: this.restHeaders(accessToken),
      });

      const orgUrns = (acls.elements ?? [])
        .filter(
          (el) =>
            el.organization &&
            (el.role === 'ADMINISTRATOR' || el.role === 'CONTENT_ADMIN'),
        )
        .map((el) => el.organization!);

      for (const orgUrn of orgUrns) {
        const orgId = orgUrn.split(':').pop() ?? orgUrn;
        try {
          const orgData = await this.requestJson<{ localizedName?: string; vanityName?: string }>(
            `https://api.linkedin.com/rest/organizations/${orgId}`,
            { headers: this.restHeaders(accessToken) },
          );
          accounts.push({
            externalAccountId: orgUrn,
            accountType: SocialAccountType.LINKEDIN_ORGANIZATION,
            username: orgData.vanityName ?? null,
            displayName: orgData.localizedName ?? `Página LinkedIn (${orgId})`,
            avatarUrl: null,
            metadata: { authorUrn: orgUrn, organizationId: orgId },
          });
        } catch {
          accounts.push({
            externalAccountId: orgUrn,
            accountType: SocialAccountType.LINKEDIN_ORGANIZATION,
            username: null,
            displayName: `Página LinkedIn (${orgId})`,
            avatarUrl: null,
            metadata: { authorUrn: orgUrn, organizationId: orgId },
          });
        }
      }
    } catch {
      // Community Management API may not be approved yet; keep personal profile working
    }

    return accounts;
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

  private buildCommentary(caption: string, hashtags: string[]): string {
    const tags = hashtags
      .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
      .join(' ')
      .trim();
    return [caption.trim(), tags].filter(Boolean).join('\n\n');
  }

  async publish(context: SocialPublishContext): Promise<SocialPublishResult> {
    const author = context.externalAccountId;
    const commentary = this.buildCommentary(context.caption, context.hashtags);

    const postBody: Record<string, unknown> = {
      author,
      commentary,
      visibility: 'PUBLIC',
      distribution: {
        feedDistribution: 'MAIN_FEED',
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      lifecycleState: 'PUBLISHED',
      isReshareDisabledByAuthor: false,
    };

    const images = context.media.filter((m) => m.kind === MediaAssetKind.IMAGE);
    const videos = context.media.filter((m) => m.kind === MediaAssetKind.VIDEO);
    const docs = context.media.filter((m) => m.kind === MediaAssetKind.DOCUMENT);

    if (images.length === 1) {
      const imageUrn = await this.uploadImage(author, images[0]!, context.accessToken);
      postBody['content'] = { media: { id: imageUrn } };
    } else if (images.length > 1) {
      const uploadedImages: Array<{ id: string }> = [];
      for (const img of images.slice(0, 20)) {
        const urn = await this.uploadImage(author, img, context.accessToken);
        uploadedImages.push({ id: urn });
      }
      postBody['content'] = { multiImage: { images: uploadedImages } };
    } else if (videos.length === 1) {
      const videoUrn = await this.uploadVideo(author, videos[0]!, context.accessToken);
      postBody['content'] = { media: { id: videoUrn } };
    } else if (docs.length === 1) {
      const doc = docs[0]!;
      const docUrn = await this.uploadDocument(author, doc, context.accessToken);
      postBody['content'] = {
        media: {
          title: doc.fileName,
          id: docUrn,
        },
      };
    }

    const response = await fetch('https://api.linkedin.com/rest/posts', {
      method: 'POST',
      headers: this.restHeaders(context.accessToken),
      body: JSON.stringify(postBody),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      await this.throwLinkedInError(response);
    }

    const postUrn = response.headers.get('x-restli-id') ?? null;
    const externalPostUrl = postUrn ? `https://www.linkedin.com/feed/update/${postUrn}/` : null;

    return {
      status: 'PUBLISHED',
      externalPostId: postUrn,
      externalPostUrl,
      rawResponse: { id: postUrn },
    };
  }

  async getPublicationStatus(
    context: SocialPublicationStatusContext,
  ): Promise<SocialPublicationStatusResult> {
    if (!context.externalPostId) {
      return {
        status: 'FAILED',
        errorCode: 'LINKEDIN_NO_POST_ID',
        errorMessage: 'Nenhum URN de post LinkedIn disponível para consulta.',
      };
    }

    const encoded = encodeURIComponent(context.externalPostId);
    const data = await this.requestJson<{ lifecycleState?: string }>(
      `https://api.linkedin.com/rest/posts/${encoded}`,
      { headers: this.restHeaders(context.accessToken) },
    );

    if (data.lifecycleState === 'PUBLISHED') {
      return {
        status: 'PUBLISHED',
        externalPostId: context.externalPostId,
        externalPostUrl: `https://www.linkedin.com/feed/update/${context.externalPostId}/`,
      };
    }

    return { status: 'PROCESSING' };
  }

  async disconnect(): Promise<void> {
    // LinkedIn OAuth tokens do not expose a universal self-serve revoke endpoint for all apps;
    // local encrypted credentials are removed atomically by SocialAccountsService.
  }

  private async downloadMediaBytes(media: ResolvedMediaItem): Promise<ArrayBuffer> {
    const res = await fetch(media.signedUrl, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) {
      throw new SocialProviderError(
        `Não foi possível baixar mídia do storage para upload no LinkedIn (${res.status}).`,
        { code: 'LINKEDIN_STORAGE_FETCH_FAILED', retryable: true },
      );
    }
    return res.arrayBuffer();
  }

  private async uploadImage(
    owner: string,
    media: ResolvedMediaItem,
    accessToken: string,
  ): Promise<string> {
    const init = await this.requestJson<{
      value?: { uploadUrl?: string; image?: string };
    }>('https://api.linkedin.com/rest/images?action=initializeUpload', {
      method: 'POST',
      headers: this.restHeaders(accessToken),
      body: JSON.stringify({ initializeUploadRequest: { owner } }),
    });

    const uploadUrl = init.value?.uploadUrl;
    const imageUrn = init.value?.image;
    if (!uploadUrl || !imageUrn) {
      throw new SocialProviderError('LinkedIn não retornou uploadUrl para imagem.', {
        code: 'LINKEDIN_IMAGE_INIT_FAILED',
        retryable: true,
      });
    }

    const bytes = await this.downloadMediaBytes(media);
    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': media.mimeType,
      },
      body: bytes,
      signal: AbortSignal.timeout(30000),
    });

    if (!putRes.ok) {
      await this.throwLinkedInError(putRes);
    }

    return imageUrn;
  }

  private async uploadDocument(
    owner: string,
    media: ResolvedMediaItem,
    accessToken: string,
  ): Promise<string> {
    const init = await this.requestJson<{
      value?: { uploadUrl?: string; document?: string };
    }>('https://api.linkedin.com/rest/documents?action=initializeUpload', {
      method: 'POST',
      headers: this.restHeaders(accessToken),
      body: JSON.stringify({ initializeUploadRequest: { owner } }),
    });

    const uploadUrl = init.value?.uploadUrl;
    const docUrn = init.value?.document;
    if (!uploadUrl || !docUrn) {
      throw new SocialProviderError('LinkedIn não retornou uploadUrl para documento.', {
        code: 'LINKEDIN_DOC_INIT_FAILED',
        retryable: true,
      });
    }

    const bytes = await this.downloadMediaBytes(media);
    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': media.mimeType,
      },
      body: bytes,
      signal: AbortSignal.timeout(30000),
    });

    if (!putRes.ok) {
      await this.throwLinkedInError(putRes);
    }

    return docUrn;
  }

  private async uploadVideo(
    owner: string,
    media: ResolvedMediaItem,
    accessToken: string,
  ): Promise<string> {
    const bytes = await this.downloadMediaBytes(media);
    const init = await this.requestJson<{
      value?: {
        video?: string;
        uploadToken?: string;
        uploadInstructions?: Array<{ uploadUrl: string; firstByte: number; lastByte: number }>;
      };
    }>('https://api.linkedin.com/rest/videos?action=initializeUpload', {
      method: 'POST',
      headers: this.restHeaders(accessToken),
      body: JSON.stringify({
        initializeUploadRequest: {
          owner,
          fileSizeBytes: bytes.byteLength,
          uploadCaptions: false,
          uploadThumbnail: false,
        },
      }),
    });

    const videoUrn = init.value?.video;
    const instructions = init.value?.uploadInstructions ?? [];
    if (!videoUrn || instructions.length === 0) {
      throw new SocialProviderError('LinkedIn não retornou instruções de upload de vídeo.', {
        code: 'LINKEDIN_VIDEO_INIT_FAILED',
        retryable: true,
      });
    }

    const uploadedPartIds: string[] = [];
    for (const part of instructions) {
      const slice = bytes.slice(part.firstByte, part.lastByte + 1);
      const partRes = await fetch(part.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: slice,
        signal: AbortSignal.timeout(60000),
      });
      if (!partRes.ok) {
        await this.throwLinkedInError(partRes);
      }
      const etag = partRes.headers.get('etag');
      if (etag) {
        uploadedPartIds.push(etag);
      }
    }

    await this.requestJson('https://api.linkedin.com/rest/videos?action=finalizeUpload', {
      method: 'POST',
      headers: this.restHeaders(accessToken),
      body: JSON.stringify({
        finalizeUploadRequest: {
          video: videoUrn,
          uploadToken: init.value?.uploadToken ?? '',
          uploadedPartIds,
        },
      }),
    });

    return videoUrn;
  }

  private async requestJson<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(25000),
    });

    if (!response.ok) {
      await this.throwLinkedInError(response);
    }

    const text = await response.text();
    return (text ? JSON.parse(text) : {}) as T;
  }

  private async throwLinkedInError(response: Response): Promise<never> {
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const message =
      typeof body['message'] === 'string'
        ? body['message']
        : `Erro na API do LinkedIn (HTTP ${response.status}).`;
    const isRateLimit = response.status === 429;
    const isTokenError = response.status === 401;
    const retryAfter = Number(response.headers.get('retry-after') ?? 0) || undefined;

    throw new SocialProviderError(message, {
      code: `LINKEDIN_${response.status}`,
      httpStatus: response.status,
      retryable: isRateLimit || response.status >= 500,
      rateLimited: isRateLimit,
      retryAfterSeconds: retryAfter,
      tokenExpiredOrRevoked: isTokenError,
      providerResponse: { status: response.status, serviceErrorCode: body['serviceErrorCode'] },
    });
  }
}
