import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { ApprovalsService } from './approvals.service';
import {
  CreateShareLinkDto,
  ListApprovalsQueryDto,
  SendForApprovalDto,
} from './dto/approval.dto';

@ApiTags('Approvals & Share Links')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller()
export class ApprovalsController {
  constructor(private readonly approvalsService: ApprovalsService) {}

  @Get('approvals')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista solicitações de aprovação na Central de Aprovações' })
  listApprovals(@CurrentOrg() org: OrganizationContext, @Query() query: ListApprovalsQueryDto) {
    return this.approvalsService.listApprovalRequests(org.id, query);
  }

  @Post('contents/:contentId/send-for-approval')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Trava versão atual, envia conteúdo para aprovação e gera link seguro' })
  sendForApproval(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: SendForApprovalDto,
  ) {
    return this.approvalsService.sendForApproval(org.id, user.id, contentId, dto);
  }

  @Get('share-links')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista links externos de aprovação da organização' })
  listShareLinks(
    @CurrentOrg() org: OrganizationContext,
    @Query('clientId') clientId?: string,
    @Query('contentId') contentId?: string,
  ) {
    return this.approvalsService.listShareLinks(org.id, { clientId, contentId });
  }

  @Post('share-links')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Gera um novo link externo seguro (token exibido apenas uma vez)' })
  createShareLink(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateShareLinkDto,
  ) {
    return this.approvalsService.createShareLink(org.id, user.id, dto);
  }

  @Post('share-links/:shareLinkId/revoke')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Revoga imediatamente um link externo de aprovação' })
  revokeShareLink(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('shareLinkId', ParseUUIDPipe) shareLinkId: string,
  ) {
    return this.approvalsService.revokeShareLink(org.id, user.id, shareLinkId);
  }
}
