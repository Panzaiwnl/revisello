import type {
  PublicationAttemptStatus,
  SocialAccountStatus,
  SocialAccountType,
  SocialProvider,
  SocialPublicationStatus,
} from '@revisello/shared';
import { apiRequest, type ApiRequestOptions } from '@/lib/api-client';

export interface PublicationAttemptItem {
  id: string;
  attemptNumber: number;
  status: PublicationAttemptStatus;
  httpStatus: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface PublicationItem {
  id: string;
  contentId: string;
  contentVersionId: string;
  socialAccountId: string;
  provider: SocialProvider;
  status: SocialPublicationStatus;
  scheduledAt: string | null;
  timezone: string;
  publishedAt: string | null;
  externalPostId: string | null;
  externalPostUrl: string | null;
  attemptCount: number;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  createdAt: string;
  socialAccount: {
    id: string;
    provider: SocialProvider;
    accountType: SocialAccountType;
    username: string | null;
    displayName: string;
    avatarUrl: string | null;
    status: SocialAccountStatus;
  };
  contentVersion?: {
    id: string;
    versionNumber: number;
  };
  attempts: PublicationAttemptItem[];
}

export interface ValidatePublicationsResult {
  valid: boolean;
  results: Array<{
    socialAccountId: string;
    provider: SocialProvider;
    displayName: string;
    valid: boolean;
    errors: string[];
    warnings: string[];
  }>;
}

export function listPublications(
  params: { contentId?: string; clientId?: string; status?: SocialPublicationStatus },
  auth: ApiRequestOptions,
) {
  const qs = new URLSearchParams();
  if (params.contentId) qs.set('contentId', params.contentId);
  if (params.clientId) qs.set('clientId', params.clientId);
  if (params.status) qs.set('status', params.status);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{ data: PublicationItem[] }>(`/publishing${query}`, auth);
}

export function validatePublications(
  payload: { contentId: string; contentVersionId: string; socialAccountIds: string[] },
  auth: ApiRequestOptions,
) {
  return apiRequest<ValidatePublicationsResult>('/publishing/validate', {
    ...auth,
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createPublications(
  payload: {
    contentId: string;
    contentVersionId: string;
    socialAccountIds: string[];
    scheduledAt?: string;
    timezone?: string;
  },
  auth: ApiRequestOptions,
) {
  return apiRequest<{ data: PublicationItem[] }>('/publishing', {
    ...auth,
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function cancelPublication(publicationId: string, auth: ApiRequestOptions) {
  return apiRequest<PublicationItem>(`/publishing/${publicationId}/cancel`, {
    ...auth,
    method: 'POST',
  });
}

export function retryPublication(publicationId: string, auth: ApiRequestOptions) {
  return apiRequest<PublicationItem>(`/publishing/${publicationId}/retry`, {
    ...auth,
    method: 'POST',
  });
}
