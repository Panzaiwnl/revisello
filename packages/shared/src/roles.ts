import { MemberRole } from './enums';

const ROLE_WEIGHT: Record<MemberRole, number> = {
  [MemberRole.VIEWER]: 1,
  [MemberRole.CREATOR]: 2,
  [MemberRole.MANAGER]: 3,
  [MemberRole.ADMIN]: 4,
  [MemberRole.OWNER]: 5,
};

export function hasMinimumRole(userRole: MemberRole, minimumRole: MemberRole): boolean {
  return ROLE_WEIGHT[userRole] >= ROLE_WEIGHT[minimumRole];
}
