import { ConflictException, ForbiddenException, GoneException, NotFoundException } from '@nestjs/common';
import { ApprovalStatus, CommentType, ShareLinkScope } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StorageService } from '../media/storage.service';
import { PortalService } from './portal.service';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const CLIENT_ID = '22222222-2222-4222-8222-222222222222';
const CONTENT_A_ID = '33333333-3333-4333-8333-333333333333';
const CONTENT_OTHER_ID = '44444444-4444-4444-8444-444444444444';
const VERSION_1_ID = '55555555-5555-4555-8555-555555555555';
const VERSION_2_ID = '66666666-6666-4666-8666-666666666666';

describe('PortalService (ShareLink Security, Internal Comment Isolation & Versioning)', () => {
  let service: PortalService;
  let prisma: {
    shareLink: { findUnique: jest.Mock; update: jest.Mock };
    content: { findMany: jest.Mock; findFirst: jest.Mock };
    approvalRequest: { findFirst: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      shareLink: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      content: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
      },
      approvalRequest: {
        findFirst: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    const storageService = {
      createSignedReadUrl: jest.fn().mockResolvedValue('https://signed.example/media'),
    };

    service = new PortalService(
      prisma as unknown as PrismaService,
      storageService as unknown as StorageService,
    );
  });

  it('rejects unknown token with 404 NotFoundException', async () => {
    prisma.shareLink.findUnique.mockResolvedValue(null);
    await expect(service.getPortalData('invalid-token')).rejects.toThrow(NotFoundException);
  });

  it('rejects revoked ShareLink with 410 GoneException', async () => {
    prisma.shareLink.findUnique.mockResolvedValue({
      id: 'sl-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 86400000),
    });
    await expect(service.getPortalData('revoked-token')).rejects.toThrow(GoneException);
  });

  it('rejects expired ShareLink with 410 GoneException', async () => {
    prisma.shareLink.findUnique.mockResolvedValue({
      id: 'sl-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1000),
    });
    await expect(service.getPortalData('expired-token')).rejects.toThrow(GoneException);
  });

  it('never exposes INTERNAL comments in portal queries', async () => {
    prisma.shareLink.findUnique.mockResolvedValue({
      id: 'sl-1',
      organizationId: ORG_ID,
      clientId: CLIENT_ID,
      scope: ShareLinkScope.CONTENT,
      contentId: CONTENT_A_ID,
      contentPlanId: null,
      label: 'Link',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86400000),
      client: { id: CLIENT_ID, name: 'Café Aurora' },
      contentPlan: null,
    });

    await service.getPortalData('valid-token');

    const findManyArg = prisma.content.findMany.mock.calls[0]?.[0] as {
      include: { comments: { where: { type: { not: string } } } };
    };
    expect(findManyArg.include.comments.where).toEqual({
      type: { not: CommentType.INTERNAL },
    });
  });

  it('blocks approving a content outside the ShareLink scope', async () => {
    prisma.shareLink.findUnique.mockResolvedValue({
      id: 'sl-1',
      organizationId: ORG_ID,
      clientId: CLIENT_ID,
      scope: ShareLinkScope.CONTENT,
      contentId: CONTENT_A_ID,
      contentPlanId: null,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86400000),
    });

    await expect(
      service.approveContent(
        'valid-token',
        CONTENT_OTHER_ID,
        { contentVersionId: VERSION_1_ID, approverName: 'Mariana' },
        { ipAddress: '127.0.0.1', userAgent: 'Jest' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects approving an outdated content version with 409 ConflictException', async () => {
    prisma.shareLink.findUnique.mockResolvedValue({
      id: 'sl-1',
      organizationId: ORG_ID,
      clientId: CLIENT_ID,
      scope: ShareLinkScope.CONTENT,
      contentId: CONTENT_A_ID,
      contentPlanId: null,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86400000),
    });
    prisma.content.findFirst.mockResolvedValue({
      id: CONTENT_A_ID,
      organizationId: ORG_ID,
      clientId: CLIENT_ID,
      approvalStatus: ApprovalStatus.AWAITING_APPROVAL,
      currentVersionId: VERSION_2_ID,
      currentVersionNumber: 2,
    });

    await expect(
      service.approveContent(
        'valid-token',
        CONTENT_A_ID,
        { contentVersionId: VERSION_1_ID, approverName: 'Mariana' },
        { ipAddress: '127.0.0.1', userAgent: 'Jest' },
      ),
    ).rejects.toThrow(ConflictException);
  });
});
