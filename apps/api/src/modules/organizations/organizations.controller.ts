import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { OrganizationsService } from './organizations.service';

@ApiTags('Organizations & Team')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista organizações onde o usuário autenticado é membro ativo' })
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.organizationsService.listForUser(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Cria uma nova organização e vincula o criador como OWNER' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateOrganizationDto) {
    return this.organizationsService.create(user, dto);
  }

  @Get('current')
  @RequireRole(MemberRole.VIEWER)
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Retorna detalhes da organização ativa e uso do plano' })
  getCurrent(@CurrentOrg() org: OrganizationContext) {
    return this.organizationsService.getCurrent(org.id);
  }

  @Patch('current')
  @RequireRole(MemberRole.ADMIN)
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Atualiza dados e configurações da organização ativa' })
  updateCurrent(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateOrganizationDto,
  ) {
    return this.organizationsService.updateCurrent(org.id, user.id, dto);
  }

  @Get('current/members')
  @RequireRole(MemberRole.VIEWER)
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Lista membros ativos da organização' })
  listMembers(@CurrentOrg() org: OrganizationContext) {
    return this.organizationsService.listMembers(org.id);
  }

  @Patch('current/members/:memberId')
  @RequireRole(MemberRole.ADMIN)
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Altera papel (role) de um membro da organização' })
  updateMemberRole(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.organizationsService.updateMemberRole(org.id, user.id, org.role, memberId, dto);
  }

  @Delete('current/members/:memberId')
  @RequireRole(MemberRole.ADMIN)
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Remove um membro da organização' })
  removeMember(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.organizationsService.removeMember(org.id, user.id, org.role, memberId);
  }

  @Get('current/invitations')
  @RequireRole(MemberRole.ADMIN)
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Lista convites da organização' })
  listInvitations(@CurrentOrg() org: OrganizationContext) {
    return this.organizationsService.listInvitations(org.id);
  }

  @Post('current/invitations')
  @RequireRole(MemberRole.ADMIN)
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Cria convite de novo membro (respeitando limite do plano)' })
  createInvitation(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.organizationsService.createInvitation(org.id, user.id, org.role, dto);
  }

  @Delete('current/invitations/:invitationId')
  @RequireRole(MemberRole.ADMIN)
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Revoga convite pendente' })
  revokeInvitation(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
  ) {
    return this.organizationsService.revokeInvitation(org.id, user.id, invitationId);
  }
}

@ApiTags('Organizations & Team')
@ApiBearerAuth()
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post(':token/accept')
  @ApiOperation({ summary: 'Aceita convite pendente usando token criptográfico' })
  accept(@CurrentUser() user: AuthenticatedUser, @Param('token') token: string) {
    return this.organizationsService.acceptInvitation(user, token);
  }
}
