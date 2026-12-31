import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { PlansService } from './plans.service';

@ApiTags('Plans & Subscription')
@ApiBearerAuth()
@Controller()
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @Get('plans')
  @ApiOperation({ summary: 'Lista planos ativos disponíveis na plataforma' })
  listPlans() {
    return this.plansService.listActivePlans();
  }

  @Get('subscription')
  @RequireRole(MemberRole.VIEWER)
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Retorna assinatura ativa e consumo atual da organização' })
  getSubscription(@CurrentOrg() org: OrganizationContext) {
    return this.plansService.getOrganizationSubscriptionAndUsage(org.id);
  }
}
