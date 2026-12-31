import type {
  ApprovalStatus,
  ContentType,
  PublicationStatus,
  SocialPlatform,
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
  PUBLISHED: 'Publicado',
  CANCELLED: 'Cancelado',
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
  YOUTUBE: 'YouTube',
  OTHER: 'Outro',
};
