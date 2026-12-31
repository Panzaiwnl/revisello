import type {
  ApprovalStatus,
  ContentPlanStatus,
  ContentType,
  MediaAssetKind,
  PublicationStatus,
  SocialPlatform,
} from '@revisello/shared';
import { apiRequest } from '@/lib/api-client';

export interface AuthOrgHeaders {
  accessToken: string;
  organizationId: string;
}

export interface ContentPlanRecord {
  id: string;
  clientId: string;
  title: string;
  description: string | null;
  startDate: string;
  endDate: string;
  status: ContentPlanStatus;
  client?: { id: string; name: string; logoUrl: string | null };
  _count?: { contents: number };
}

export interface MediaAssetRecord {
  id: string;
  clientId: string;
  contentId: string | null;
  contentVersionId: string | null;
  fileName: string;
  mimeType: string;
  kind: MediaAssetKind;
  sizeBytes: number;
  sortOrder: number;
  status: string;
  signedUrl: string | null;
  createdAt: string;
  client?: { id: string; name: string };
  content?: { id: string; title: string } | null;
}

export interface ContentListItem {
  id: string;
  clientId: string;
  contentPlanId: string | null;
  assigneeId: string | null;
  title: string;
  type: ContentType;
  platform: SocialPlatform;
  approvalStatus: ApprovalStatus;
  publicationStatus: PublicationStatus;
  scheduledAt: string | null;
  currentVersionNumber: number;
  coverUrl: string | null;
  latestCaption: string | null;
  client: { id: string; name: string; logoUrl: string | null };
  contentPlan: { id: string; title: string } | null;
  assignee: { id: string; fullName: string } | null;
}

export interface ContentVersionRecord {
  id: string;
  versionNumber: number;
  description: string | null;
  caption: string | null;
  hashtags: string[];
  changeSummary: string | null;
  isLocked: boolean;
  createdAt: string;
  createdBy: { id: string; fullName: string };
  mediaAssets: MediaAssetRecord[];
  approvalDecisions: Array<{
    id: string;
    decision: string;
    feedback: string | null;
    approverName: string;
    decidedAt: string;
  }>;
}

export interface ContentDetailRecord {
  id: string;
  clientId: string;
  contentPlanId: string | null;
  assigneeId: string | null;
  title: string;
  type: ContentType;
  platform: SocialPlatform;
  approvalStatus: ApprovalStatus;
  publicationStatus: PublicationStatus;
  scheduledAt: string | null;
  currentVersionId: string | null;
  currentVersionNumber: number;
  client: { id: string; name: string; logoUrl: string | null };
  contentPlan: { id: string; title: string } | null;
  assignee: { id: string; fullName: string; email: string } | null;
  currentVersion: ContentVersionRecord | null;
  versions: ContentVersionRecord[];
}

export function listContentPlans(params: { clientId?: string }, auth: AuthOrgHeaders) {
  const qs = new URLSearchParams();
  if (params.clientId) qs.set('clientId', params.clientId);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<ContentPlanRecord[]>(`/content-plans${suffix}`, auth);
}

export function createContentPlan(
  payload: {
    clientId: string;
    title: string;
    description?: string;
    startDate: string;
    endDate: string;
  },
  auth: AuthOrgHeaders,
) {
  return apiRequest<ContentPlanRecord>('/content-plans', {
    method: 'POST',
    body: JSON.stringify(payload),
    ...auth,
  });
}

export function listContents(
  params: {
    clientId?: string;
    platform?: SocialPlatform;
    type?: ContentType;
    approvalStatus?: ApprovalStatus;
    from?: string;
    to?: string;
    search?: string;
    limit?: number;
  },
  auth: AuthOrgHeaders,
) {
  const qs = new URLSearchParams();
  if (params.clientId) qs.set('clientId', params.clientId);
  if (params.platform) qs.set('platform', params.platform);
  if (params.type) qs.set('type', params.type);
  if (params.approvalStatus) qs.set('approvalStatus', params.approvalStatus);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';

  return apiRequest<{ data: ContentListItem[]; meta: { total: number } }>(`/contents${suffix}`, auth);
}

export function getContentById(contentId: string, auth: AuthOrgHeaders) {
  return apiRequest<ContentDetailRecord>(`/contents/${contentId}`, auth);
}

export function createContent(
  payload: {
    clientId: string;
    contentPlanId?: string;
    title: string;
    type: ContentType;
    platform: SocialPlatform;
    scheduledAt?: string;
    description?: string;
    caption?: string;
    hashtags?: string[];
  },
  auth: AuthOrgHeaders,
) {
  return apiRequest<{ id: string }>('/contents', {
    method: 'POST',
    body: JSON.stringify(payload),
    ...auth,
  });
}

export function updateContent(
  contentId: string,
  payload: {
    title?: string;
    type?: ContentType;
    platform?: SocialPlatform;
    scheduledAt?: string | null;
    description?: string;
    caption?: string;
    hashtags?: string[];
    changeSummary?: string;
  },
  auth: AuthOrgHeaders,
) {
  return apiRequest(`/contents/${contentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    ...auth,
  });
}

export function createContentVersion(
  contentId: string,
  payload: { caption?: string; description?: string; hashtags?: string[]; changeSummary?: string },
  auth: AuthOrgHeaders,
) {
  return apiRequest(`/contents/${contentId}/versions`, {
    method: 'POST',
    body: JSON.stringify(payload),
    ...auth,
  });
}

export function transitionContentStatus(
  contentId: string,
  status: ApprovalStatus,
  auth: AuthOrgHeaders,
) {
  return apiRequest(`/contents/${contentId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
    ...auth,
  });
}

export function updatePublicationStatus(
  contentId: string,
  publicationStatus: PublicationStatus,
  auth: AuthOrgHeaders,
) {
  return apiRequest(`/contents/${contentId}/publication-status`, {
    method: 'PATCH',
    body: JSON.stringify({ publicationStatus }),
    ...auth,
  });
}

export function reorderContentMedia(
  contentId: string,
  mediaAssetIds: string[],
  auth: AuthOrgHeaders,
) {
  return apiRequest(`/contents/${contentId}/media-order`, {
    method: 'PATCH',
    body: JSON.stringify({ mediaAssetIds }),
    ...auth,
  });
}

export async function uploadMediaDirect(
  params: {
    file: File;
    clientId: string;
    contentId?: string;
    contentVersionId?: string;
    sortOrder?: number;
  },
  auth: AuthOrgHeaders,
): Promise<MediaAssetRecord> {
  const presigned = await apiRequest<{
    asset: { id: string };
    uploadUrl: string;
  }>('/media/presign', {
    method: 'POST',
    body: JSON.stringify({
      clientId: params.clientId,
      contentId: params.contentId,
      contentVersionId: params.contentVersionId,
      fileName: params.file.name,
      mimeType: params.file.type || 'application/octet-stream',
      sizeBytes: params.file.size,
      sortOrder: params.sortOrder ?? 0,
    }),
    ...auth,
  });

  const uploadRes = await fetch(presigned.uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': params.file.type || 'application/octet-stream',
    },
    body: params.file,
  });

  if (!uploadRes.ok) {
    throw new Error('Falha ao enviar o arquivo para o armazenamento.');
  }

  return apiRequest<MediaAssetRecord>(`/media/${presigned.asset.id}/confirm`, {
    method: 'POST',
    ...auth,
  });
}

export function listMediaLibrary(
  params: { clientId?: string; kind?: MediaAssetKind; search?: string },
  auth: AuthOrgHeaders,
) {
  const qs = new URLSearchParams();
  if (params.clientId) qs.set('clientId', params.clientId);
  if (params.kind) qs.set('kind', params.kind);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{ data: MediaAssetRecord[]; meta: { total: number } }>(`/media${suffix}`, auth);
}

export function deleteMediaAsset(assetId: string, auth: AuthOrgHeaders) {
  return apiRequest(`/media/${assetId}`, {
    method: 'DELETE',
    ...auth,
  });
}
