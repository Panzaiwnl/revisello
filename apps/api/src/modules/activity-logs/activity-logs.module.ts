import { Controller, Get, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';

@ApiTags('Activity Logs')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('activity-logs')
export class ActivityLogsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista histórico de auditoria operacional da organização' })
  async list(
    @CurrentOrg() org: OrganizationContext,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
  ) {
    const logs = await this.prisma.activityLog.findMany({
      where: {
        organizationId: org.id,
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
      },
      include: {
        actorProfile: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return logs.map((log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      actorName: log.actorProfile?.fullName || log.externalActorName || 'Sistema',
      metadata: log.metadata,
      createdAt: log.createdAt,
    }));
  }
}

@Module({
  controllers: [ActivityLogsController],
})
export class ActivityLogsModule {}
