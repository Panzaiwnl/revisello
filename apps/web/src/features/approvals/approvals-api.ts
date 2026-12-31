import type {
  ApprovalRequestStatus,
  ApprovalStatus,
  CommentType,
  ContentType,
  MediaAssetKind,
  ShareLinkScope,
  SocialPlatform,
} from '@revisello/shared';
import type { AuthOrgHeaders } from '@/features/contents/contents-api';
import { apiRequest } from '@/lib/api-client';

export interface ApprovalRequestItem {
  id: string;
  status: ApprovalRequestStatus;
  dueAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  content: {
    id: string;
    title: string;
    type: ContentType;
    platform: SocialPlatform;
    approvalStatus: ApprovalStatus;
    scheduledAt: string | null;
    client: { id: string; name: string };
  };
  contentVersion: { id: string; versionNumber: number };
  requestedBy: { id: string; fullName: string };
  decisions: Array<{
    id: string;
    decision: string;
    feedback: string | null;
    approverName: string;
    decidedAt: string;
  }>;
}

export interface ShareLinkItem {
  id: string;
  scope: ShareLinkScope;
  clientId: string;
  contentId: string | null;
  contentPlanId: string | null;
  label: string | null;
  expiresAt: string;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  accessCount: number;
  createdAt: string;
}

export interface ContentCommentItem {
  id: string;
  contentVersionId: string;
  type: CommentType;
  body: string;
  externalAuthorName: string | null;
  authorProfile: { id: string; fullName: string; avatarUrl: string | null } | null;
  contentVersion: { id: string; versionNumber: number };
  createdAt: string;
}

export interface PortalResponse {
  shareLink: {
    id: string;
    scope: ShareLinkScope;
    label: string | null;
    expiresAt: string;
  };
  client: {
    id: string;
    name: string;
    companyName: string | null;
    logoUrl: string | null;
    brandIdentity: { primaryColor?: string; secondaryColor?: string } | null;
  };
  contentPlan: {
    id: string;
    title: string;
    startDate: string;
    endDate: string;
  } | null;
  contents: Array<{
    id: string;
    title: string;
    type: ContentType;
    platform: SocialPlatform;
    approvalStatus: ApprovalStatus;
    scheduledAt: string | null;
    currentVersionId: string | null;
    currentVersionNumber: number;
    versions: Array<{
      id: string;
      versionNumber: number;
      description: string | null;
      caption: string | null;
      hashtags: string[];
      createdAt: string;
      mediaAssets: Array<{
        id: string;
        fileName: string;
        mimeType: string;
        kind: MediaAssetKind;
        sortOrder: number;
        signedUrl: string | null;
      }>;
      decisions: Array<{
        id: string;
        decision: string;
        feedback: string | null;
        approverName: string;
        decidedAt: string;
      }>;
    }>;
    comments: Array<{
      id: string;
      contentVersionId: string;
      type: CommentType;
      body: string;
      authorName: string;
      createdAt: string;
    }>;
  }>;
}

export function listApprovals(
  params: { status?: ApprovalRequestStatus; clientId?: string; overdueOnly?: boolean },
  auth: AuthOrgHeaders,
) {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.clientId) qs.set('clientId', params.clientId);
  if (params.overdueOnly) qs.set('overdueOnly', 'true');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<ApprovalRequestItem[]>(`/approvals${suffix}`, auth);
}

export function sendContentForApproval(
  contentId: string,
  payload: { dueAt?: string; createShareLink?: boolean; expiresInDays?: number },
  auth: AuthOrgHeaders,
) {
  return apiRequest<{
    approvalRequest: { id: string };
    shareLink: { id: string; expiresAt: string } | null;
    shareToken: string | null;
  }>(`/contents/${contentId}/send-for-approval`, {
    method: 'POST',
    body: JSON.stringify(payload),
    ...auth,
  });
}

export function listShareLinks(
  params: { clientId?: string; contentId?: string },
  auth: AuthOrgHeaders,
) {
  const qs = new URLSearchParams();
  if (params.clientId) qs.set('clientId', params.clientId);
  if (params.contentId) qs.set('contentId', params.contentId);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<ShareLinkItem[]>(`/share-links${suffix}`, auth);
}

export function revokeShareLink(shareLinkId: string, auth: AuthOrgHeaders) {
  return apiRequest(`/share-links/${shareLinkId}/revoke`, {
    method: 'POST',
    ...auth,
  });
}

export function listContentComments(contentId: string, auth: AuthOrgHeaders) {
  return apiRequest<ContentCommentItem[]>(`/contents/${contentId}/comments`, auth);
}

export function createContentComment(
  contentId: string,
  payload: { body: string; type: 'INTERNAL' | 'EXTERNAL'; contentVersionId?: string },
  auth: AuthOrgHeaders,
) {
  return apiRequest<ContentCommentItem>(`/contents/${contentId}/comments`, {
    method: 'POST',
    body: JSON.stringify(payload),
    ...auth,
  });
}

export function getPublicPortal(token: string) {
  return apiRequest<PortalResponse>(`/public/portal/${encodeURIComponent(token)}`);
}

export function portalApproveContent(
  token: string,
  contentId: string,
  payload: {
    contentVersionId: string;
    approverName: string;
    approverEmail?: string;
    feedback?: string;
  },
) {
  return apiRequest(`/public/portal/${encodeURIComponent(token)}/contents/${contentId}/approve`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function portalRequestChanges(
  token: string,
  contentId: string,
  payload: {
    contentVersionId: string;
    approverName: string;
    approverEmail?: string;
    feedback: string;
  },
) {
  return apiRequest(
    `/public/portal/${encodeURIComponent(token)}/contents/${contentId}/request-changes`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function portalAddComment(
  token: string,
  contentId: string,
  payload: {
    contentVersionId: string;
    authorName: string;
    authorEmail?: string;
    body: string;
  },
) {
  return apiRequest(`/public/portal/${encodeURIComponent(token)}/contents/${contentId}/comments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
