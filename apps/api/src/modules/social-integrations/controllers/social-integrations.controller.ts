import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireOrg,
  RequireRole,
} from '../../../common/tenancy/organization.decorators';
import { ListSocialAccountsQueryDto, StartOAuthDto } from '../dto/social-integration.dto';
import { SocialAccountsService } from '../services/social-accounts.service';

@ApiTags('Social Integrations')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@RequireOrg()
@Controller('social-integrations')
export class SocialIntegrationsController {
  constructor(private readonly socialAccountsService: SocialAccountsService) {}

  @Get('providers')
  @ApiOperation({ summary: 'Listar plataformas sociais suportadas e status de configuração' })
  listProviders() {
    return this.socialAccountsService.listProviders();
  }

  @Get('accounts')
  @ApiOperation({ summary: 'Listar contas sociais conectadas da organização (opcionalmente por cliente)' })
  listAccounts(
    @CurrentOrg() org: OrganizationContext,
    @Query() query: ListSocialAccountsQueryDto,
  ) {
    return this.socialAccountsService.listAccounts(org.id, query);
  }

  @Post('oauth/start')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Iniciar fluxo OAuth 2.0 oficial para conectar conta social de um cliente' })
  startOAuth(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StartOAuthDto,
  ) {
    return this.socialAccountsService.startOAuth(org.id, user.id, dto);
  }

  @Delete('accounts/:accountId')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Desconectar conta social e remover credenciais criptografadas' })
  disconnect(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('accountId', new ParseUUIDPipe()) accountId: string,
  ) {
    return this.socialAccountsService.disconnect(org.id, accountId, user.id);
  }
}
