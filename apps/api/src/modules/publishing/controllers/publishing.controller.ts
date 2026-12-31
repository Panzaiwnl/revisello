import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireOrg,
  RequireRole,
} from '../../../common/tenancy/organization.decorators';
import {
  CreatePublicationsDto,
  ListPublicationsQueryDto,
  ValidatePublicationsDto,
} from '../dto/publishing.dto';
import { PublishingService } from '../services/publishing.service';

@ApiTags('Publishing')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@RequireOrg()
@Controller('publishing')
export class PublishingController {
  constructor(private readonly publishingService: PublishingService) {}

  @Get()
  @ApiOperation({ summary: 'Listar histórico e agendamentos de publicações sociais' })
  list(@CurrentOrg() org: OrganizationContext, @Query() query: ListPublicationsQueryDto) {
    return this.publishingService.listPublications(org.id, query);
  }

  @Post('validate')
  @RequireRole(MemberRole.CREATOR)
  @ApiOperation({ summary: 'Validar requisitos de mídia e legenda por plataforma antes de publicar' })
  validate(@CurrentOrg() org: OrganizationContext, @Body() dto: ValidatePublicationsDto) {
    return this.publishingService.validateForAccounts(org.id, dto);
  }

  @Post()
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Publicar imediatamente ou agendar versão aprovada nas contas sociais selecionadas' })
  create(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePublicationsDto,
  ) {
    return this.publishingService.createPublications(org.id, user.id, dto);
  }

  @Post(':publicationId/cancel')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Cancelar uma publicação agendada ou com falha' })
  cancel(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('publicationId', new ParseUUIDPipe()) publicationId: string,
  ) {
    return this.publishingService.cancelPublication(org.id, publicationId, user.id);
  }

  @Post(':publicationId/retry')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Tentar novamente uma publicação com falha' })
  retry(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('publicationId', new ParseUUIDPipe()) publicationId: string,
  ) {
    return this.publishingService.retryPublication(org.id, publicationId, user.id);
  }
}
