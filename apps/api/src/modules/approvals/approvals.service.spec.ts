import { createHash } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { ShareLinkScope } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ApprovalsService } from './approvals.service';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const CLIENT_ID = '22222222-2222-4222-8222-222222222222';
const CONTENT_ID = '33333333-3333-4333-8333-333333333333';
const ACTOR_ID = '44444444-4444-4444-8444-444444444444';

describe('ApprovalsService (ShareLink Hash & Cross-Tenant Isolation)', () => {
  let service: ApprovalsService;
  let prisma: {
    client: { findFirst: jest.Mock };
    content: { findFirst: jest.Mock };
    shareLink: { create: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
    activityLog: { create: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      client: { findFirst: jest.fn() },
      content: { findFirst: jest.fn() },
      shareLink: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
      activityLog: { create: jest.fn() },
    };

    service = new ApprovalsService(prisma as unknown as PrismaService);
  });

  it('persists only SHA-256 tokenHash when generating a ShareLink', async () => {
    prisma.client.findFirst.mockResolvedValue({ id: CLIENT_ID });
    prisma.content.findFirst.mockResolvedValue({ id: CONTENT_ID });
    prisma.shareLink.create.mockImplementation(
      async ({ data }: { data: { tokenHash: string } }) => ({
        id: 'sl-1',
        scope: ShareLinkScope.CONTENT,
        clientId: CLIENT_ID,
        contentId: CONTENT_ID,
        expiresAt: new Date(Date.now() + 86400000),
        tokenHash: data.tokenHash,
      }),
    );

    const res = await service.createShareLink(ORG_A_ID, ACTOR_ID, {
      clientId: CLIENT_ID,
      scope: ShareLinkScope.CONTENT,
      contentId: CONTENT_ID,
      expiresInDays: 7,
    });

    const saved = prisma.shareLink.create.mock.calls[0]?.[0] as { data: { tokenHash: string } };
    const expectedHash = createHash('sha256').update(res.shareToken).digest('hex');

    expect(saved.data.tokenHash).toBe(expectedHash);
    expect(saved.data.tokenHash).not.toBe(res.shareToken);
  });

  it('prevents Org A from revoking a ShareLink belonging to Org B', async () => {
    prisma.shareLink.findFirst.mockResolvedValue(null);

    await expect(service.revokeShareLink(ORG_A_ID, ACTOR_ID, 'sl-org-b')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.shareLink.update).not.toHaveBeenCalled();
  });
});
