import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard & Feed Preview')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller()
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('dashboard/summary')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Retorna métricas operacionais reais, entregas e atividades recentes' })
  getSummary(
    @CurrentOrg() org: OrganizationContext,
    @Query('clientId') clientId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.dashboardService.getSummary(org.id, { clientId, from, to });
  }

  @Get('feed-preview/:clientId')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Retorna grade de prévia do feed do Instagram para um cliente' })
  getFeedPreview(
    @CurrentOrg() org: OrganizationContext,
    @Param('clientId', ParseUUIDPipe) clientId: string,
  ) {
    return this.dashboardService.getInstagramFeedPreview(org.id, clientId);
  }
}
