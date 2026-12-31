import {
  ContentType,
  MediaAssetKind,
  SocialAccountType,
  SocialProvider,
  SocialValidationResult,
} from '@revisello/shared';

export interface OAuthAuthorizationParams {
  state: string;
  redirectUri: string;
  codeChallenge?: string;
}

export interface OAuthTokenExchangeParams {
  code: string;
  redirectUri: string;
  codeVerifier?: string;
}

export interface OAuthTokenResult {
  accessToken: string;
  refreshToken?: string | null;
  tokenType?: string;
  expiresAt?: Date | null;
  refreshExpiresAt?: Date | null;
  grantedScopes: string[];
}

export interface AvailableSocialAccount {
  externalAccountId: string;
  accountType: SocialAccountType;
  username?: string | null;
  displayName: string;
  avatarUrl?: string | null;
  accessToken?: string;
  tokenExpiresAt?: Date | null;
  metadata?: Record<string, unknown>;
}

export interface ResolvedMediaItem {
  id: string;
  kind: MediaAssetKind;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  signedUrl: string;
}

export interface SocialPublishContext {
  externalAccountId: string;
  accountType: SocialAccountType;
  accessToken: string;
  contentType: ContentType;
  caption: string;
  hashtags: string[];
  media: ResolvedMediaItem[];
  metadata?: Record<string, unknown>;
  existingContainerId?: string | null;
}

export interface SocialPublishResult {
  status: 'PUBLISHED' | 'PROCESSING';
  externalContainerId?: string | null;
  externalPostId?: string | null;
  externalPostUrl?: string | null;
  rawResponse?: Record<string, unknown>;
}

export interface SocialPublicationStatusContext {
  externalAccountId: string;
  accessToken: string;
  externalContainerId?: string | null;
  externalPostId?: string | null;
}

export interface SocialPublicationStatusResult {
  status: 'PROCESSING' | 'PUBLISHED' | 'FAILED';
  externalPostId?: string | null;
  externalPostUrl?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  rawResponse?: Record<string, unknown>;
}

export class SocialProviderError extends Error {
  constructor(
    message: string,
    public readonly options: {
      code: string;
      httpStatus?: number;
      retryable?: boolean;
      rateLimited?: boolean;
      retryAfterSeconds?: number;
      tokenExpiredOrRevoked?: boolean;
      providerResponse?: Record<string, unknown>;
    },
  ) {
    super(message);
    this.name = 'SocialProviderError';
  }
}

export interface SocialProviderAdapter {
  readonly provider: SocialProvider;
  readonly supportsPkce: boolean;

  isConfigured(): boolean;

  getAuthorizationUrl(params: OAuthAuthorizationParams): string;

  exchangeCodeForToken(params: OAuthTokenExchangeParams): Promise<OAuthTokenResult>;

  refreshAccessToken(params: {
    accessToken: string;
    refreshToken?: string | null;
  }): Promise<OAuthTokenResult | null>;

  listAvailableAccounts(accessToken: string): Promise<AvailableSocialAccount[]>;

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
  }): SocialValidationResult;

  publish(context: SocialPublishContext): Promise<SocialPublishResult>;

  getPublicationStatus(
    context: SocialPublicationStatusContext,
  ): Promise<SocialPublicationStatusResult>;

  disconnect(params: { accessToken: string; externalAccountId: string }): Promise<void>;
}
