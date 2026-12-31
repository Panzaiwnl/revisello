import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StorageService } from '../media/storage.service';
import { DashboardService } from './dashboard.service';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const CLIENT_ORG_B_ID = '99999999-9999-4999-8999-999999999999';

describe('DashboardService (Metrics & Cross-Tenant Isolation)', () => {
  let service: DashboardService;
  let prisma: {
    client: { count: jest.Mock; findFirst: jest.Mock };
    content: { count: jest.Mock; findMany: jest.Mock };
    approvalRequest: { count: jest.Mock };
    activityLog: { findMany: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      client: { count: jest.fn().mockResolvedValue(3), findFirst: jest.fn() },
      content: {
        count: jest.fn().mockResolvedValue(2),
        findMany: jest.fn().mockResolvedValue([]),
      },
      approvalRequest: { count: jest.fn().mockResolvedValue(1) },
      activityLog: { findMany: jest.fn().mockResolvedValue([]) },
    };

    const storageService = {
      createSignedReadUrl: jest.fn().mockResolvedValue('https://signed.example/img.png'),
    };

    service = new DashboardService(
      prisma as unknown as PrismaService,
      storageService as unknown as StorageService,
    );
  });

  it('scopes all dashboard summary queries to organizationId', async () => {
    const summary = await service.getSummary(ORG_A_ID, {});

    expect(summary.metrics.activeClients).toBe(3);
    expect(summary.metrics.overdueApprovals).toBe(1);
    expect(prisma.client.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_A_ID }),
      }),
    );
    expect(prisma.activityLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORG_A_ID },
      }),
    );
  });

  it('blocks Org A from viewing Instagram feed preview of a client from Org B', async () => {
    prisma.client.findFirst.mockResolvedValue(null);

    await expect(service.getInstagramFeedPreview(ORG_A_ID, CLIENT_ORG_B_ID)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.client.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: CLIENT_ORG_B_ID, organizationId: ORG_A_ID },
      }),
    );
  });
});
