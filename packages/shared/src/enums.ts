export const MemberRole = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  CREATOR: 'CREATOR',
  VIEWER: 'VIEWER',
} as const;
export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole];

export const MemberStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
} as const;
export type MemberStatus = (typeof MemberStatus)[keyof typeof MemberStatus];

export const InvitationStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REVOKED: 'REVOKED',
  EXPIRED: 'EXPIRED',
} as const;
export type InvitationStatus = (typeof InvitationStatus)[keyof typeof InvitationStatus];

export const ClientStatus = {
  ACTIVE: 'ACTIVE',
  ARCHIVED: 'ARCHIVED',
} as const;
export type ClientStatus = (typeof ClientStatus)[keyof typeof ClientStatus];

export const ContentPlanStatus = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  ARCHIVED: 'ARCHIVED',
} as const;
export type ContentPlanStatus = (typeof ContentPlanStatus)[keyof typeof ContentPlanStatus];

export const ContentType = {
  IMAGE: 'IMAGE',
  CAROUSEL: 'CAROUSEL',
  VIDEO: 'VIDEO',
  REELS: 'REELS',
  STORIES: 'STORIES',
  TEXT: 'TEXT',
  BANNER: 'BANNER',
  GENERIC: 'GENERIC',
} as const;
export type ContentType = (typeof ContentType)[keyof typeof ContentType];

export const SocialPlatform = {
  INSTAGRAM: 'INSTAGRAM',
  FACEBOOK: 'FACEBOOK',
  LINKEDIN: 'LINKEDIN',
  TIKTOK: 'TIKTOK',
  PINTEREST: 'PINTEREST',
  THREADS: 'THREADS',
  YOUTUBE: 'YOUTUBE',
  GOOGLE_BUSINESS_PROFILE: 'GOOGLE_BUSINESS_PROFILE',
  X: 'X',
  OTHER: 'OTHER',
} as const;
export type SocialPlatform = (typeof SocialPlatform)[keyof typeof SocialPlatform];

export const SocialProvider = {
  INSTAGRAM: 'INSTAGRAM',
  FACEBOOK: 'FACEBOOK',
  LINKEDIN: 'LINKEDIN',
  TIKTOK: 'TIKTOK',
  PINTEREST: 'PINTEREST',
  THREADS: 'THREADS',
  YOUTUBE: 'YOUTUBE',
  GOOGLE_BUSINESS_PROFILE: 'GOOGLE_BUSINESS_PROFILE',
  X: 'X',
} as const;
export type SocialProvider = (typeof SocialProvider)[keyof typeof SocialProvider];

export const SocialAccountType = {
  INSTAGRAM_BUSINESS: 'INSTAGRAM_BUSINESS',
  INSTAGRAM_CREATOR: 'INSTAGRAM_CREATOR',
  FACEBOOK_PAGE: 'FACEBOOK_PAGE',
  LINKEDIN_PERSON: 'LINKEDIN_PERSON',
  LINKEDIN_ORGANIZATION: 'LINKEDIN_ORGANIZATION',
} as const;
export type SocialAccountType = (typeof SocialAccountType)[keyof typeof SocialAccountType];

export const SocialAccountStatus = {
  CONNECTED: 'CONNECTED',
  EXPIRED: 'EXPIRED',
  REVOKED: 'REVOKED',
  ERROR: 'ERROR',
  DISCONNECTED: 'DISCONNECTED',
} as const;
export type SocialAccountStatus = (typeof SocialAccountStatus)[keyof typeof SocialAccountStatus];

export const SocialPublicationStatus = {
  PENDING: 'PENDING',
  SCHEDULED: 'SCHEDULED',
  PROCESSING: 'PROCESSING',
  PUBLISHED: 'PUBLISHED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;
export type SocialPublicationStatus =
  (typeof SocialPublicationStatus)[keyof typeof SocialPublicationStatus];

export const PublicationAttemptStatus = {
  STARTED: 'STARTED',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  RATE_LIMITED: 'RATE_LIMITED',
} as const;
export type PublicationAttemptStatus =
  (typeof PublicationAttemptStatus)[keyof typeof PublicationAttemptStatus];

export const ApprovalStatus = {
  DRAFT: 'DRAFT',
  IN_PRODUCTION: 'IN_PRODUCTION',
  INTERNAL_REVIEW: 'INTERNAL_REVIEW',
  AWAITING_APPROVAL: 'AWAITING_APPROVAL',
  CHANGES_REQUESTED: 'CHANGES_REQUESTED',
  APPROVED: 'APPROVED',
  ARCHIVED: 'ARCHIVED',
} as const;
export type ApprovalStatus = (typeof ApprovalStatus)[keyof typeof ApprovalStatus];

export const PublicationStatus = {
  UNSCHEDULED: 'UNSCHEDULED',
  SCHEDULED: 'SCHEDULED',
  PROCESSING: 'PROCESSING',
  PUBLISHED: 'PUBLISHED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;
export type PublicationStatus = (typeof PublicationStatus)[keyof typeof PublicationStatus];

export const MediaAssetStatus = {
  PENDING: 'PENDING',
  READY: 'READY',
  DELETED: 'DELETED',
} as const;
export type MediaAssetStatus = (typeof MediaAssetStatus)[keyof typeof MediaAssetStatus];

export const MediaAssetKind = {
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO',
  DOCUMENT: 'DOCUMENT',
} as const;
export type MediaAssetKind = (typeof MediaAssetKind)[keyof typeof MediaAssetKind];

export const CommentType = {
  INTERNAL: 'INTERNAL',
  EXTERNAL: 'EXTERNAL',
  CHANGE_REQUEST: 'CHANGE_REQUEST',
  APPROVAL_NOTE: 'APPROVAL_NOTE',
} as const;
export type CommentType = (typeof CommentType)[keyof typeof CommentType];

export const ApprovalRequestStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  CHANGES_REQUESTED: 'CHANGES_REQUESTED',
  CANCELLED: 'CANCELLED',
  SUPERSEDED: 'SUPERSEDED',
} as const;
export type ApprovalRequestStatus =
  (typeof ApprovalRequestStatus)[keyof typeof ApprovalRequestStatus];

export const ApprovalDecisionType = {
  APPROVED: 'APPROVED',
  CHANGES_REQUESTED: 'CHANGES_REQUESTED',
} as const;
export type ApprovalDecisionType =
  (typeof ApprovalDecisionType)[keyof typeof ApprovalDecisionType];

export const ShareLinkScope = {
  CONTENT: 'CONTENT',
  CONTENT_PLAN: 'CONTENT_PLAN',
} as const;
export type ShareLinkScope = (typeof ShareLinkScope)[keyof typeof ShareLinkScope];

export const NotificationType = {
  CONTENT_SENT_FOR_APPROVAL: 'CONTENT_SENT_FOR_APPROVAL',
  CONTENT_APPROVED: 'CONTENT_APPROVED',
  CHANGES_REQUESTED: 'CHANGES_REQUESTED',
  NEW_COMMENT: 'NEW_COMMENT',
  MEMBER_INVITED: 'MEMBER_INVITED',
  UPCOMING_DEADLINE: 'UPCOMING_DEADLINE',
  PUBLICATION_PUBLISHED: 'PUBLICATION_PUBLISHED',
  PUBLICATION_FAILED: 'PUBLICATION_FAILED',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const SubscriptionStatus = {
  ACTIVE: 'ACTIVE',
  TRIALING: 'TRIALING',
  PAST_DUE: 'PAST_DUE',
  CANCELLED: 'CANCELLED',
} as const;
export type SubscriptionStatus = (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];
