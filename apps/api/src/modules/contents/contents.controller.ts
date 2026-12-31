import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { ContentsService } from './contents.service';
import {
  CreateContentDto,
  CreateContentVersionDto,
  ListContentsQueryDto,
  ReorderMediaDto,
  UpdateApprovalStatusDto,
  UpdateContentDto,
  UpdatePublicationStatusDto,
} from './dto/content.dto';

@ApiTags('Contents & Versions')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('contents')
export class ContentsController {
  constructor(private readonly contentsService: ContentsService) {}

  @Get()
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista conteúdos com filtros (calendário mensal, semanal e lista)' })
  list(@CurrentOrg() org: OrganizationContext, @Query() query: ListContentsQueryDto) {
    return this.contentsService.list(org.id, query);
  }

  @Post()
  @RequireRole(MemberRole.CREATOR)
  @ApiOperation({ summary: 'Cria um novo conteúdo e sua versão v1 inicial' })
  create(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateContentDto,
  ) {
    return this.contentsService.create(org.id, user.id, dto);
  }

  @Get(':contentId')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Retorna detalhes do conteúdo, versão atual, mídias e histórico' })
  findById(
    @CurrentOrg() org: OrganizationContext,
    @Param('contentId', ParseUUIDPipe) contentId: string,
  ) {
    return this.contentsService.findById(org.id, contentId);
  }

  @Patch(':contentId')
  @RequireRole(MemberRole.CREATOR)
  @ApiOperation({ summary: 'Atualiza conteúdo (gera nova versão automaticamente se já aprovado)' })
  update(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: UpdateContentDto,
  ) {
    return this.contentsService.update(org.id, user.id, contentId, dto);
  }

  @Post(':contentId/versions')
  @RequireRole(MemberRole.CREATOR)
  @ApiOperation({ summary: 'Cria nova versão (vN+1) do conteúdo' })
  createVersion(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: CreateContentVersionDto,
  ) {
    return this.contentsService.createVersion(org.id, user.id, contentId, dto);
  }

  @Get(':contentId/versions')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista histórico completo de versões do conteúdo' })
  listVersions(
    @CurrentOrg() org: OrganizationContext,
    @Param('contentId', ParseUUIDPipe) contentId: string,
  ) {
    return this.contentsService.listVersions(org.id, contentId);
  }

  @Patch(':contentId/status')
  @RequireRole(MemberRole.CREATOR)
  @ApiOperation({ summary: 'Executa transição controlada na máquina de estados de aprovação' })
  transitionStatus(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: UpdateApprovalStatusDto,
  ) {
    return this.contentsService.transitionStatus(org.id, user.id, contentId, dto);
  }

  @Patch(':contentId/publication-status')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Atualiza status de publicação de forma independente da aprovação' })
  updatePublicationStatus(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: UpdatePublicationStatusDto,
  ) {
    return this.contentsService.updatePublicationStatus(org.id, user.id, contentId, dto);
  }

  @Patch(':contentId/media-order')
  @RequireRole(MemberRole.CREATOR)
  @ApiOperation({ summary: 'Reordena as mídias da versão atual (carrossel)' })
  reorderMedia(
    @CurrentOrg() org: OrganizationContext,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: ReorderMediaDto,
  ) {
    return this.contentsService.reorderMedia(org.id, contentId, dto);
  }
}
