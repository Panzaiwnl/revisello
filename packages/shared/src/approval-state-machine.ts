import { ApprovalStatus } from './enums';

export const ALLOWED_APPROVAL_TRANSITIONS: Record<ApprovalStatus, readonly ApprovalStatus[]> = {
  [ApprovalStatus.DRAFT]: [
    ApprovalStatus.IN_PRODUCTION,
    ApprovalStatus.AWAITING_APPROVAL,
    ApprovalStatus.ARCHIVED,
  ],
  [ApprovalStatus.IN_PRODUCTION]: [
    ApprovalStatus.DRAFT,
    ApprovalStatus.INTERNAL_REVIEW,
    ApprovalStatus.AWAITING_APPROVAL,
    ApprovalStatus.ARCHIVED,
  ],
  [ApprovalStatus.INTERNAL_REVIEW]: [
    ApprovalStatus.IN_PRODUCTION,
    ApprovalStatus.AWAITING_APPROVAL,
    ApprovalStatus.ARCHIVED,
  ],
  [ApprovalStatus.AWAITING_APPROVAL]: [
    ApprovalStatus.APPROVED,
    ApprovalStatus.CHANGES_REQUESTED,
    ApprovalStatus.IN_PRODUCTION,
    ApprovalStatus.ARCHIVED,
  ],
  [ApprovalStatus.CHANGES_REQUESTED]: [
    ApprovalStatus.IN_PRODUCTION,
    ApprovalStatus.AWAITING_APPROVAL,
    ApprovalStatus.ARCHIVED,
  ],
  [ApprovalStatus.APPROVED]: [ApprovalStatus.IN_PRODUCTION, ApprovalStatus.ARCHIVED],
  [ApprovalStatus.ARCHIVED]: [ApprovalStatus.DRAFT],
};

export function canTransitionApprovalStatus(
  from: ApprovalStatus,
  to: ApprovalStatus,
): boolean {
  if (from === to) {
    return false;
  }
  return ALLOWED_APPROVAL_TRANSITIONS[from].includes(to);
}

export function getNextApprovalStatuses(from: ApprovalStatus): readonly ApprovalStatus[] {
  return ALLOWED_APPROVAL_TRANSITIONS[from];
}
