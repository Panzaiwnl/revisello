import { BadRequestException, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MemberRole, MemberStatus } from '@revisello/shared';
import { RequestWithAuth } from '../auth/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { OrganizationContextGuard } from './organization-context.guard';
import { MINIMUM_ROLE_KEY, REQUIRE_ORG_KEY } from './organization.decorators';
import { RolesGuard } from './roles.guard';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const USER_A_ID = '22222222-2222-4222-8222-222222222222';

function createMockExecutionContext(request: Partial<RequestWithAuth>): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('OrganizationContextGuard & RolesGuard', () => {
  let reflector: jest.Mocked<Reflector>;
  let prisma: { organizationMember: { findUnique: jest.Mock } };
  let orgGuard: OrganizationContextGuard;
  let rolesGuard: RolesGuard;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as jest.Mocked<Reflector>;

    prisma = {
      organizationMember: {
        findUnique: jest.fn(),
      },
    };

    orgGuard = new OrganizationContextGuard(reflector, prisma as unknown as PrismaService);
    rolesGuard = new RolesGuard(reflector);
  });

  it('bypasses organization check when route does not require org context', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const ctx = createMockExecutionContext({ headers: {} });

    await expect(orgGuard.canActivate(ctx)).resolves.toBe(true);
    expect(prisma.organizationMember.findUnique).not.toHaveBeenCalled();
  });

  it('rejects requests with missing or invalid X-Organization-Id header', async () => {
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      key === REQUIRE_ORG_KEY ? true : undefined,
    );
    const ctx = createMockExecutionContext({
      user: { id: USER_A_ID, email: 'a@test.com', fullName: 'User A' },
      headers: { 'x-organization-id': 'invalid-id' },
    });

    await expect(orgGuard.canActivate(ctx)).rejects.toThrow(BadRequestException);
  });

  it('blocks cross-tenant access when user is not an active member of target organization', async () => {
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      key === MINIMUM_ROLE_KEY ? MemberRole.VIEWER : undefined,
    );
    prisma.organizationMember.findUnique.mockResolvedValue(null);

    const ctx = createMockExecutionContext({
      user: { id: USER_A_ID, email: 'a@test.com', fullName: 'User A' },
      headers: { 'x-organization-id': ORG_A_ID },
    });

    await expect(orgGuard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('populates orgContext when user is an active member', async () => {
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      key === MINIMUM_ROLE_KEY ? MemberRole.MANAGER : undefined,
    );
    prisma.organizationMember.findUnique.mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333',
      role: MemberRole.ADMIN,
      status: MemberStatus.ACTIVE,
    });

    const req: Partial<RequestWithAuth> = {
      user: { id: USER_A_ID, email: 'a@test.com', fullName: 'User A' },
      headers: { 'x-organization-id': ORG_A_ID },
    };
    const ctx = createMockExecutionContext(req);

    await expect(orgGuard.canActivate(ctx)).resolves.toBe(true);
    expect(req.orgContext).toEqual({
      id: ORG_A_ID,
      role: MemberRole.ADMIN,
      memberId: '33333333-3333-4333-8333-333333333333',
    });
  });

  it('RolesGuard enforces minimum role hierarchy', () => {
    reflector.getAllAndOverride.mockReturnValue(MemberRole.ADMIN);

    const creatorCtx = createMockExecutionContext({
      orgContext: { id: ORG_A_ID, role: MemberRole.CREATOR, memberId: 'm1' },
    });
    expect(() => rolesGuard.canActivate(creatorCtx)).toThrow(ForbiddenException);

    const ownerCtx = createMockExecutionContext({
      orgContext: { id: ORG_A_ID, role: MemberRole.OWNER, memberId: 'm2' },
    });
    expect(rolesGuard.canActivate(ownerCtx)).toBe(true);
  });
});
