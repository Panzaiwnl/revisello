import { ForbiddenException, Injectable } from '@nestjs/common';
import { ClientStatus, InvitationStatus, MemberStatus } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  async listActivePlans() {
    const plans = await this.prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { priceMonthlyCents: 'asc' },
    });

    return plans.map((plan) => ({
      ...plan,
      maxStorageBytes: Number(plan.maxStorageBytes),
    }));
  }

  async ensureDefaultFreePlan() {
    return this.prisma.plan.upsert({
      where: { code: 'FREE' },
      update: {},
      create: {
        code: 'FREE',
        name: 'Gratuito (MVP)',
        description: 'Ideal para freelancers validando o fluxo de aprovação criativa.',
        priceMonthlyCents: 0,
        maxClients: 3,
        maxMembers: 2,
        maxStorageBytes: BigInt(500 * 1024 * 1024),
        features: {
          feedPreview: true,
          portalApproval: true,
          versionHistory: true,
        },
      },
    });
  }

  async getOrganizationSubscriptionAndUsage(organizationId: string) {
    const [organization, subscription, activeClientsCount, activeMembersCount] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { storageUsedBytes: true },
      }),
      this.prisma.subscription.findUnique({
        where: { organizationId },
        include: { plan: true },
      }),
      this.prisma.client.count({
        where: { organizationId, status: ClientStatus.ACTIVE },
      }),
      this.prisma.organizationMember.count({
        where: { organizationId, status: MemberStatus.ACTIVE },
      }),
    ]);

    if (!subscription) {
      return null;
    }

    return {
      id: subscription.id,
      status: subscription.status,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      plan: {
        ...subscription.plan,
        maxStorageBytes: Number(subscription.plan.maxStorageBytes),
      },
      usage: {
        clients: activeClientsCount,
        members: activeMembersCount,
        storageUsedBytes: Number(organization?.storageUsedBytes ?? 0n),
      },
    };
  }

  async assertCanAddMember(organizationId: string): Promise<void> {
    const subscription = await this.prisma.subscription.findUnique({
      where: { organizationId },
      include: { plan: true },
    });

    if (!subscription) {
      return;
    }

    const [activeMembers, pendingInvitations] = await Promise.all([
      this.prisma.organizationMember.count({
        where: { organizationId, status: MemberStatus.ACTIVE },
      }),
      this.prisma.invitation.count({
        where: {
          organizationId,
          status: InvitationStatus.PENDING,
          expiresAt: { gt: new Date() },
        },
      }),
    ]);

    if (activeMembers + pendingInvitations >= subscription.plan.maxMembers) {
      throw new ForbiddenException({
        code: 'PLAN_MEMBER_LIMIT_REACHED',
        message: `Limite de ${subscription.plan.maxMembers} membros atingido no plano ${subscription.plan.name}.`,
      });
    }
  }

  async assertCanAddClient(organizationId: string): Promise<void> {
    const subscription = await this.prisma.subscription.findUnique({
      where: { organizationId },
      include: { plan: true },
    });

    if (!subscription) {
      return;
    }

    const activeClients = await this.prisma.client.count({
      where: { organizationId, status: ClientStatus.ACTIVE },
    });

    if (activeClients >= subscription.plan.maxClients) {
      throw new ForbiddenException({
        code: 'PLAN_CLIENT_LIMIT_REACHED',
        message: `Limite de ${subscription.plan.maxClients} clientes ativos atingido no plano ${subscription.plan.name}.`,
      });
    }
  }

  async assertCanUploadBytes(organizationId: string, additionalBytes: number): Promise<void> {
    const [organization, subscription] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { storageUsedBytes: true },
      }),
      this.prisma.subscription.findUnique({
        where: { organizationId },
        include: { plan: true },
      }),
    ]);

    if (!organization || !subscription) {
      return;
    }

    const projected = organization.storageUsedBytes + BigInt(additionalBytes);
    if (projected > subscription.plan.maxStorageBytes) {
      throw new ForbiddenException({
        code: 'PLAN_STORAGE_LIMIT_REACHED',
        message: `Limite de armazenamento do plano ${subscription.plan.name} excedido.`,
      });
    }
  }
}
