import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { MemberRole } from '@revisello/shared';
import { RequestWithAuth } from '../auth/current-user.decorator';

export const REQUIRE_ORG_KEY = 'requireOrg';
export const MINIMUM_ROLE_KEY = 'minimumRole';

export interface OrganizationContext {
  id: string;
  role: MemberRole;
  memberId: string;
}

export const RequireOrg = () => SetMetadata(REQUIRE_ORG_KEY, true);

export const RequireRole = (minimumRole: MemberRole) =>
  SetMetadata(MINIMUM_ROLE_KEY, minimumRole);

export const CurrentOrg = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): OrganizationContext => {
    const request = ctx.switchToHttp().getRequest<RequestWithAuth>();
    if (!request.orgContext) {
      throw new Error('Organization context not found on request');
    }
    return request.orgContext;
  },
);
