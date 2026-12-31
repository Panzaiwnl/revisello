import type {
  ApprovalStatus,
  ContentType,
  PublicationStatus,
  SocialAccountStatus,
  SocialPlatform,
  SocialPublicationStatus,
} from '@revisello/shared';

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  DRAFT: 'Rascunho',
  IN_PRODUCTION: 'Em produção',
  INTERNAL_REVIEW: 'Revisão interna',
  AWAITING_APPROVAL: 'Aguardando aprovação',
  CHANGES_REQUESTED: 'Alteração solicitada',
  APPROVED: 'Aprovado',
  ARCHIVED: 'Arquivado',
};

export const APPROVAL_STATUS_CLASSES: Record<ApprovalStatus, string> = {
  DRAFT: 'bg-muted text-muted-foreground border-border',
  IN_PRODUCTION: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  INTERNAL_REVIEW: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  AWAITING_APPROVAL: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  CHANGES_REQUESTED: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  APPROVED: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  ARCHIVED: 'bg-muted text-muted-foreground border-border',
};

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  UNSCHEDULED: 'Não agendado',
  SCHEDULED: 'Agendado',
  PROCESSING: 'Publicando',
  PUBLISHED: 'Publicado',
  FAILED: 'Falha na publicação',
  CANCELLED: 'Cancelado',
};

export const PUBLICATION_STATUS_CLASSES: Record<PublicationStatus, string> = {
  UNSCHEDULED: 'bg-muted text-muted-foreground border-border',
  SCHEDULED: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  PROCESSING: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  PUBLISHED: 'bg-teal-500/20 text-teal-800 dark:text-teal-200 border-teal-500/40',
  FAILED: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40',
  CANCELLED: 'bg-muted text-muted-foreground border-border',
};

export const SOCIAL_PUBLICATION_STATUS_LABELS: Record<SocialPublicationStatus, string> = {
  PENDING: 'Pendente',
  SCHEDULED: 'Agendado',
  PROCESSING: 'Publicando',
  PUBLISHED: 'Publicado',
  FAILED: 'Falhou',
  CANCELLED: 'Cancelado',
};

export const SOCIAL_PUBLICATION_STATUS_CLASSES: Record<SocialPublicationStatus, string> = {
  PENDING: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  SCHEDULED: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  PROCESSING: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  PUBLISHED: 'bg-teal-500/20 text-teal-800 dark:text-teal-200 border-teal-500/40',
  FAILED: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40',
  CANCELLED: 'bg-muted text-muted-foreground border-border',
};

export const SOCIAL_ACCOUNT_STATUS_LABELS: Record<SocialAccountStatus, string> = {
  CONNECTED: 'Conectada',
  EXPIRED: 'Expirada',
  REVOKED: 'Revogada',
  ERROR: 'Erro',
  DISCONNECTED: 'Desconectada',
};

export const SOCIAL_ACCOUNT_STATUS_CLASSES: Record<SocialAccountStatus, string> = {
  CONNECTED: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  EXPIRED: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  REVOKED: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  ERROR: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
  DISCONNECTED: 'bg-muted text-muted-foreground border-border',
};

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  IMAGE: 'Imagem',
  CAROUSEL: 'Carrossel',
  VIDEO: 'Vídeo',
  REELS: 'Reels',
  STORIES: 'Stories',
  TEXT: 'Texto',
  BANNER: 'Banner',
  GENERIC: 'Material criativo',
};

export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  LINKEDIN: 'LinkedIn',
  TIKTOK: 'TikTok',
  PINTEREST: 'Pinterest',
  THREADS: 'Threads',
  YOUTUBE: 'YouTube',
  GOOGLE_BUSINESS_PROFILE: 'Google Business Profile',
  X: 'X',
  OTHER: 'Outro',
};
