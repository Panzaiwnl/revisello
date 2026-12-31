import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(organizationId: string, recipientId: string) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { organizationId, recipientId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.notification.count({
        where: { organizationId, recipientId, readAt: null },
      }),
    ]);

    return {
      data: items,
      unreadCount,
    };
  }

  async markAsRead(organizationId: string, recipientId: string, notificationId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        organizationId,
        recipientId,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'NOTIFICATION_NOT_FOUND',
        message: 'Notificação não encontrada.',
      });
    }

    return this.prisma.notification.update({
      where: { id: existing.id },
      data: { readAt: new Date() },
    });
  }

  async markAllAsRead(organizationId: string, recipientId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { organizationId, recipientId, readAt: null },
      data: { readAt: new Date() },
    });

    return { updatedCount: result.count };
  }
}
