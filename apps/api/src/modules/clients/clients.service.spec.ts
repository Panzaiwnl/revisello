import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ClientStatus } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PlansService } from '../plans/plans.service';
import { ClientsService } from './clients.service';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const CLIENT_IN_ORG_B_ID = '99999999-9999-4999-8999-999999999999';
const ACTOR_ID = '22222222-2222-4222-8222-222222222222';

describe('ClientsService (CRUD, Plan Limits & Cross-Tenant Isolation)', () => {
  let service: ClientsService;
  let prisma: {
    client: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    content: {
      count: jest.Mock;
    };
    activityLog: {
      create: jest.Mock;
    };
  };
  let plansService: {
    assertCanAddClient: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      client: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      content: {
        count: jest.fn(),
      },
      activityLog: {
        create: jest.fn(),
      },
    };

    plansService = {
      assertCanAddClient: jest.fn().mockResolvedValue(undefined),
    };

    service = new ClientsService(
      prisma as unknown as PrismaService,
      plansService as unknown as PlansService,
    );
  });

  it('creates a client inside organizationId, enforces plan limit, and writes activity log', async () => {
    prisma.client.create.mockResolvedValue({
      id: 'client-1',
      organizationId: ORG_A_ID,
      name: 'Café Aurora',
      status: ClientStatus.ACTIVE,
    });

    const created = await service.create(ORG_A_ID, ACTOR_ID, {
      name: '  Café Aurora  ',
      email: 'Contato@CafeAurora.com.br',
      segment: 'Alimentos',
    });

    expect(plansService.assertCanAddClient).toHaveBeenCalledWith(ORG_A_ID);
    expect(prisma.client.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG_A_ID,
          name: 'Café Aurora',
          email: 'contato@cafeaurora.com.br',
        }),
      }),
    );
    expect(prisma.activityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG_A_ID,
          action: 'CLIENT_CREATED',
        }),
      }),
    );
    expect(created.id).toBe('client-1');
  });

  it('blocks client creation when plan client limit is reached', async () => {
    plansService.assertCanAddClient.mockRejectedValue(
      new ForbiddenException('PLAN_CLIENT_LIMIT_REACHED'),
    );

    await expect(service.create(ORG_A_ID, ACTOR_ID, { name: 'Cliente Extra' })).rejects.toThrow(
      ForbiddenException,
    );
    expect(prisma.client.create).not.toHaveBeenCalled();
  });

  it('prevents Org A from reading, updating, archiving, or restoring a client from Org B', async () => {
    prisma.client.findFirst.mockResolvedValue(null);

    await expect(service.findById(ORG_A_ID, CLIENT_IN_ORG_B_ID)).rejects.toThrow(NotFoundException);
    await expect(
      service.update(ORG_A_ID, ACTOR_ID, CLIENT_IN_ORG_B_ID, { name: 'Hacked' }),
    ).rejects.toThrow(NotFoundException);
    await expect(service.archive(ORG_A_ID, ACTOR_ID, CLIENT_IN_ORG_B_ID)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.restore(ORG_A_ID, ACTOR_ID, CLIENT_IN_ORG_B_ID)).rejects.toThrow(
      NotFoundException,
    );

    for (const call of prisma.client.findFirst.mock.calls) {
      expect(call[0].where).toEqual({
        id: CLIENT_IN_ORG_B_ID,
        organizationId: ORG_A_ID,
      });
    }
    expect(prisma.client.update).not.toHaveBeenCalled();
  });

  it('rejects archiving an already archived client', async () => {
    prisma.client.findFirst.mockResolvedValue({
      id: 'client-1',
      organizationId: ORG_A_ID,
      name: 'Café Aurora',
      status: ClientStatus.ARCHIVED,
    });

    await expect(service.archive(ORG_A_ID, ACTOR_ID, 'client-1')).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.client.update).not.toHaveBeenCalled();
  });

  it('revalidates plan client limit when restoring an archived client', async () => {
    prisma.client.findFirst.mockResolvedValue({
      id: 'client-1',
      organizationId: ORG_A_ID,
      name: 'Café Aurora',
      status: ClientStatus.ARCHIVED,
    });
    prisma.client.update.mockResolvedValue({
      id: 'client-1',
      organizationId: ORG_A_ID,
      name: 'Café Aurora',
      status: ClientStatus.ACTIVE,
      archivedAt: null,
    });

    const restored = await service.restore(ORG_A_ID, ACTOR_ID, 'client-1');

    expect(plansService.assertCanAddClient).toHaveBeenCalledWith(ORG_A_ID);
    expect(restored.status).toBe(ClientStatus.ACTIVE);
  });
});
