import type { SocialAccountStatus, SocialAccountType, SocialProvider } from '@revisello/shared';
import { apiRequest, type ApiRequestOptions } from '@/lib/api-client';

export interface SocialProviderSummary {
  provider: SocialProvider;
  configured: boolean;
  available: boolean;
}

export interface SocialAccountItem {
  id: string;
  organizationId: string;
  clientId: string;
  provider: SocialProvider;
  accountType: SocialAccountType;
  externalAccountId: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  status: SocialAccountStatus;
  grantedScopes: string[];
  lastError: string | null;
  tokenExpiresAt: string | null;
  lastRefreshedAt: string | null;
  createdAt: string;
}

export function listSocialProviders(auth: ApiRequestOptions) {
  return apiRequest<{ active: SocialProviderSummary[]; upcoming: SocialProviderSummary[] }>(
    '/social-integrations/providers',
    auth,
  );
}

export function listSocialAccounts(
  params: { clientId?: string; provider?: SocialProvider },
  auth: ApiRequestOptions,
) {
  const qs = new URLSearchParams();
  if (params.clientId) qs.set('clientId', params.clientId);
  if (params.provider) qs.set('provider', params.provider);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{ data: SocialAccountItem[] }>(`/social-integrations/accounts${query}`, auth);
}

export function startSocialOAuth(
  payload: { clientId: string; provider: SocialProvider; redirectPath?: string },
  auth: ApiRequestOptions,
) {
  return apiRequest<{ provider: SocialProvider; authorizationUrl: string; expiresAt: string }>(
    '/social-integrations/oauth/start',
    {
      ...auth,
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function disconnectSocialAccount(accountId: string, auth: ApiRequestOptions) {
  return apiRequest<{ disconnected: boolean; id: string }>(
    `/social-integrations/accounts/${accountId}`,
    {
      ...auth,
      method: 'DELETE',
    },
  );
}
