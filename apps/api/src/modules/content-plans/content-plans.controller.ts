import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ContentPlanStatus, MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { ContentPlansService } from './content-plans.service';
import { CreateContentPlanDto, UpdateContentPlanDto } from './dto/content-plan.dto';

@ApiTags('Content Plans')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('content-plans')
export class ContentPlansController {
  constructor(private readonly contentPlansService: ContentPlansService) {}

  @Get()
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista planejamentos editoriais da organização' })
  list(
    @CurrentOrg() org: OrganizationContext,
    @Query('clientId') clientId?: string,
    @Query('status') status?: ContentPlanStatus,
  ) {
    return this.contentPlansService.list(org.id, { clientId, status });
  }

  @Post()
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Cria um novo planejamento editorial para um cliente' })
  create(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateContentPlanDto,
  ) {
    return this.contentPlansService.create(org.id, user.id, dto);
  }

  @Get(':planId')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Retorna detalhes do planejamento e seus conteúdos' })
  findById(
    @CurrentOrg() org: OrganizationContext,
    @Param('planId', ParseUUIDPipe) planId: string,
  ) {
    return this.contentPlansService.findById(org.id, planId);
  }

  @Patch(':planId')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Atualiza um planejamento editorial' })
  update(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() dto: UpdateContentPlanDto,
  ) {
    return this.contentPlansService.update(org.id, user.id, planId, dto);
  }

  @Delete(':planId')
  @RequireRole(MemberRole.ADMIN)
  @ApiOperation({ summary: 'Remove um planejamento editorial' })
  remove(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId', ParseUUIDPipe) planId: string,
  ) {
    return this.contentPlansService.remove(org.id, user.id, planId);
  }
}
