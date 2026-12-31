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
  DRAFT: 'border-border bg-muted/70 text-muted-foreground',
  IN_PRODUCTION: 'border-accent/35 bg-accent/15 text-foreground dark:text-accent',
  INTERNAL_REVIEW: 'border-secondary bg-secondary/65 text-secondary-foreground',
  AWAITING_APPROVAL: 'border-warning/35 bg-warning/12 text-warning',
  CHANGES_REQUESTED: 'border-primary/35 bg-primary/12 text-primary',
  APPROVED: 'border-success/35 bg-success/12 text-success',
  ARCHIVED: 'border-border bg-muted/50 text-muted-foreground',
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
  UNSCHEDULED: 'border-border bg-muted/60 text-muted-foreground',
  SCHEDULED: 'border-accent/35 bg-accent/12 text-foreground dark:text-accent',
  PROCESSING: 'border-warning/35 bg-warning/12 text-warning',
  PUBLISHED: 'border-success/35 bg-success/15 text-success',
  FAILED: 'border-destructive/35 bg-destructive/12 text-destructive',
  CANCELLED: 'border-border bg-muted/60 text-muted-foreground',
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
  PENDING: 'border-warning/35 bg-warning/12 text-warning',
  SCHEDULED: 'border-accent/35 bg-accent/12 text-foreground dark:text-accent',
  PROCESSING: 'border-secondary bg-secondary/65 text-secondary-foreground',
  PUBLISHED: 'border-success/35 bg-success/15 text-success',
  FAILED: 'border-destructive/35 bg-destructive/12 text-destructive',
  CANCELLED: 'border-border bg-muted/60 text-muted-foreground',
};

export const SOCIAL_ACCOUNT_STATUS_LABELS: Record<SocialAccountStatus, string> = {
  CONNECTED: 'Conectada',
  EXPIRED: 'Expirada',
  REVOKED: 'Revogada',
  ERROR: 'Erro',
  DISCONNECTED: 'Desconectada',
};

export const SOCIAL_ACCOUNT_STATUS_CLASSES: Record<SocialAccountStatus, string> = {
  CONNECTED: 'border-success/35 bg-success/12 text-success',
  EXPIRED: 'border-warning/35 bg-warning/12 text-warning',
  REVOKED: 'border-primary/35 bg-primary/12 text-primary',
  ERROR: 'border-destructive/35 bg-destructive/12 text-destructive',
  DISCONNECTED: 'border-border bg-muted/60 text-muted-foreground',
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
