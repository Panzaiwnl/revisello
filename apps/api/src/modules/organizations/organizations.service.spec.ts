import { createHash } from 'node:crypto';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InvitationStatus, MemberRole, MemberStatus } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { OrganizationsService } from './organizations.service';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const MEMBER_IN_ORG_B_ID = '99999999-9999-4999-8999-999999999999';
const INVITE_IN_ORG_B_ID = '88888888-8888-4888-8888-888888888888';
const ACTOR_ID = '22222222-2222-4222-8222-222222222222';

describe('OrganizationsService (Multi-tenancy & Security)', () => {
  let service: OrganizationsService;
  let prisma: {
    organizationMember: {
      findFirst: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    invitation: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    activityLog: {
      create: jest.Mock;
    };
  };
  let plansService: {
    assertCanAddMember: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      organizationMember: {
        findFirst: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      invitation: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      activityLog: {
        create: jest.fn(),
      },
    };

    plansService = {
      assertCanAddMember: jest.fn().mockResolvedValue(undefined),
    };

    service = new OrganizationsService(
      prisma as unknown as PrismaService,
      plansService as unknown as PlansService,
    );
  });

  it('prevents cross-tenant member role update when member belongs to Org B', async () => {
    prisma.organizationMember.findFirst.mockResolvedValue(null);

    await expect(
      service.updateMemberRole(ORG_A_ID, ACTOR_ID, MemberRole.OWNER, MEMBER_IN_ORG_B_ID, {
        role: MemberRole.ADMIN,
      }),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.organizationMember.findFirst).toHaveBeenCalledWith({
      where: {
        id: MEMBER_IN_ORG_B_ID,
        organizationId: ORG_A_ID,
        status: MemberStatus.ACTIVE,
      },
    });
    expect(prisma.organizationMember.update).not.toHaveBeenCalled();
  });

  it('prevents cross-tenant invitation revocation when invitation belongs to Org B', async () => {
    prisma.invitation.findFirst.mockResolvedValue(null);

    await expect(
      service.revokeInvitation(ORG_A_ID, ACTOR_ID, INVITE_IN_ORG_B_ID),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.invitation.findFirst).toHaveBeenCalledWith({
      where: {
        id: INVITE_IN_ORG_B_ID,
        organizationId: ORG_A_ID,
      },
    });
    expect(prisma.invitation.update).not.toHaveBeenCalled();
  });

  it('prevents removing the last active OWNER of an organization', async () => {
    prisma.organizationMember.findFirst.mockResolvedValue({
      id: 'owner-member-id',
      organizationId: ORG_A_ID,
      profileId: ACTOR_ID,
      role: MemberRole.OWNER,
      status: MemberStatus.ACTIVE,
    });
    prisma.organizationMember.count.mockResolvedValue(1);

    await expect(
      service.removeMember(ORG_A_ID, ACTOR_ID, MemberRole.OWNER, 'owner-member-id'),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.organizationMember.delete).not.toHaveBeenCalled();
  });

  it('prevents ADMIN from altering an OWNER role', async () => {
    prisma.organizationMember.findFirst.mockResolvedValue({
      id: 'owner-member-id',
      organizationId: ORG_A_ID,
      profileId: 'other-user',
      role: MemberRole.OWNER,
      status: MemberStatus.ACTIVE,
    });

    await expect(
      service.updateMemberRole(ORG_A_ID, ACTOR_ID, MemberRole.ADMIN, 'owner-member-id', {
        role: MemberRole.MANAGER,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('stores only SHA-256 tokenHash when creating invitation and enforces plan limits', async () => {
    prisma.organizationMember.findFirst.mockResolvedValue(null);
    prisma.invitation.findFirst.mockResolvedValue(null);
    prisma.invitation.create.mockImplementation(async ({ data }: { data: { tokenHash: string } }) => ({
      id: 'invite-1',
      email: 'designer@agencia.com',
      role: MemberRole.CREATOR,
      status: InvitationStatus.PENDING,
      expiresAt: new Date(Date.now() + 86400000),
      createdAt: new Date(),
      tokenHash: data.tokenHash,
    }));

    const result = await service.createInvitation(ORG_A_ID, ACTOR_ID, MemberRole.ADMIN, {
      email: 'Designer@Agencia.com',
      role: MemberRole.CREATOR,
    });

    expect(plansService.assertCanAddMember).toHaveBeenCalledWith(ORG_A_ID);
    const savedCall = prisma.invitation.create.mock.calls[0]?.[0] as {
      data: { tokenHash: string; email: string };
    };
    const expectedHash = createHash('sha256').update(result.inviteToken).digest('hex');

    expect(savedCall.data.email).toBe('designer@agencia.com');
    expect(savedCall.data.tokenHash).toBe(expectedHash);
    expect(savedCall.data.tokenHash).not.toBe(result.inviteToken);
  });

  it('rejects accepting an invitation with a mismatched authenticated email', async () => {
    prisma.invitation.findUnique.mockResolvedValue({
      id: 'invite-1',
      organizationId: ORG_A_ID,
      email: 'convidado@agencia.com',
      role: MemberRole.CREATOR,
      status: InvitationStatus.PENDING,
      expiresAt: new Date(Date.now() + 86400000),
      organization: { id: ORG_A_ID, name: 'Org A', slug: 'org-a' },
    });

    await expect(
      service.acceptInvitation(
        { id: ACTOR_ID, email: 'intruso@outro.com', fullName: 'Intruso' },
        'some-token',
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
