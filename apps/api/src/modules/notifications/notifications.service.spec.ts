import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from './notifications.service';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const USER_A_ID = '22222222-2222-4222-8222-222222222222';

describe('NotificationsService (Tenant & Recipient Isolation)', () => {
  let service: NotificationsService;
  let prisma: {
    notification: {
      findFirst: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      notification: {
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    service = new NotificationsService(prisma as unknown as PrismaService);
  });

  it('prevents marking a notification belonging to another user or organization as read', async () => {
    prisma.notification.findFirst.mockResolvedValue(null);

    await expect(service.markAsRead(ORG_A_ID, USER_A_ID, 'other-notif')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.notification.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'other-notif',
        organizationId: ORG_A_ID,
        recipientId: USER_A_ID,
      },
      select: { id: true },
    });
    expect(prisma.notification.update).not.toHaveBeenCalled();
  });
});
