import { describe, expect, it } from 'vitest';
import {
  ApprovalStatus,
  MemberRole,
  canTransitionApprovalStatus,
  getNextApprovalStatuses,
  hasMinimumRole,
} from './index';

describe('Approval State Machine', () => {
  it('allows valid workflow transitions', () => {
    expect(canTransitionApprovalStatus(ApprovalStatus.DRAFT, ApprovalStatus.IN_PRODUCTION)).toBe(
      true,
    );
    expect(
      canTransitionApprovalStatus(ApprovalStatus.IN_PRODUCTION, ApprovalStatus.AWAITING_APPROVAL),
    ).toBe(true);
    expect(
      canTransitionApprovalStatus(ApprovalStatus.AWAITING_APPROVAL, ApprovalStatus.APPROVED),
    ).toBe(true);
    expect(
      canTransitionApprovalStatus(
        ApprovalStatus.AWAITING_APPROVAL,
        ApprovalStatus.CHANGES_REQUESTED,
      ),
    ).toBe(true);
    expect(
      canTransitionApprovalStatus(ApprovalStatus.APPROVED, ApprovalStatus.IN_PRODUCTION),
    ).toBe(true);
  });

  it('rejects invalid transitions and self-transitions', () => {
    expect(canTransitionApprovalStatus(ApprovalStatus.DRAFT, ApprovalStatus.APPROVED)).toBe(false);
    expect(canTransitionApprovalStatus(ApprovalStatus.DRAFT, ApprovalStatus.DRAFT)).toBe(false);
    expect(canTransitionApprovalStatus(ApprovalStatus.ARCHIVED, ApprovalStatus.APPROVED)).toBe(
      false,
    );
    expect(
      canTransitionApprovalStatus(ApprovalStatus.CHANGES_REQUESTED, ApprovalStatus.APPROVED),
    ).toBe(false);
  });

  it('returns allowed next statuses for a given state', () => {
    expect(getNextApprovalStatuses(ApprovalStatus.ARCHIVED)).toEqual([ApprovalStatus.DRAFT]);
  });
});

describe('Role hierarchy', () => {
  it('enforces OWNER > ADMIN > MANAGER > CREATOR > VIEWER', () => {
    expect(hasMinimumRole(MemberRole.OWNER, MemberRole.ADMIN)).toBe(true);
    expect(hasMinimumRole(MemberRole.ADMIN, MemberRole.MANAGER)).toBe(true);
    expect(hasMinimumRole(MemberRole.MANAGER, MemberRole.CREATOR)).toBe(true);
    expect(hasMinimumRole(MemberRole.CREATOR, MemberRole.VIEWER)).toBe(true);
    expect(hasMinimumRole(MemberRole.VIEWER, MemberRole.CREATOR)).toBe(false);
    expect(hasMinimumRole(MemberRole.ADMIN, MemberRole.OWNER)).toBe(false);
  });
});
