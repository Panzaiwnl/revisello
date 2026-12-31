import type { ClientStatus } from '@revisello/shared';
import { apiRequest } from '@/lib/api-client';

export interface ClientSocialLinks {
  instagram?: string;
  facebook?: string;
  linkedin?: string;
  tiktok?: string;
  website?: string;
}

export interface ClientBrandIdentity {
  primaryColor?: string;
  secondaryColor?: string;
  fonts?: string;
  guidelines?: string;
}

export interface ClientRecord {
  id: string;
  organizationId: string;
  name: string;
  companyName: string | null;
  logoUrl: string | null;
  email: string | null;
  phone: string | null;
  segment: string | null;
  socialLinks: ClientSocialLinks;
  brandIdentity: ClientBrandIdentity;
  notes: string | null;
  status: ClientStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    contentPlans: number;
    contents: number;
    mediaAssets: number;
  };
}

export interface ClientDetailRecord extends ClientRecord {
  stats: {
    contentPlans: number;
    contents: number;
    mediaAssets: number;
    pendingApprovals: number;
  };
  contentPlans: Array<{
    id: string;
    title: string;
    startDate: string;
    endDate: string;
    status: string;
  }>;
  contents: Array<{
    id: string;
    title: string;
    type: string;
    platform: string;
    approvalStatus: string;
    scheduledAt: string | null;
    updatedAt: string;
  }>;
}

export interface PaginatedClientsResponse {
  data: ClientRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface SaveClientPayload {
  name: string;
  companyName?: string;
  logoUrl?: string;
  email?: string;
  phone?: string;
  segment?: string;
  socialLinks?: ClientSocialLinks;
  brandIdentity?: ClientBrandIdentity;
  notes?: string;
}

export function listClients(
  params: { search?: string; status?: ClientStatus | 'ALL'; page?: number; limit?: number },
  auth: { accessToken: string; organizationId: string },
) {
  const qs = new URLSearchParams();
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.status) qs.set('status', params.status);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));

  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<PaginatedClientsResponse>(`/clients${suffix}`, auth);
}

export function getClientById(
  clientId: string,
  auth: { accessToken: string; organizationId: string },
) {
  return apiRequest<ClientDetailRecord>(`/clients/${clientId}`, auth);
}

export function createClient(
  payload: SaveClientPayload,
  auth: { accessToken: string; organizationId: string },
) {
  return apiRequest<ClientRecord>('/clients', {
    method: 'POST',
    body: JSON.stringify(payload),
    ...auth,
  });
}

export function updateClient(
  clientId: string,
  payload: SaveClientPayload,
  auth: { accessToken: string; organizationId: string },
) {
  return apiRequest<ClientRecord>(`/clients/${clientId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    ...auth,
  });
}

export function archiveClient(
  clientId: string,
  auth: { accessToken: string; organizationId: string },
) {
  return apiRequest<ClientRecord>(`/clients/${clientId}/archive`, {
    method: 'POST',
    ...auth,
  });
}

export function restoreClient(
  clientId: string,
  auth: { accessToken: string; organizationId: string },
) {
  return apiRequest<ClientRecord>(`/clients/${clientId}/restore`, {
    method: 'POST',
    ...auth,
  });
}
