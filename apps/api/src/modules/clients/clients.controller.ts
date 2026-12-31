import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { ClientsService } from './clients.service';
import { CreateClientDto } from './dto/create-client.dto';
import { ListClientsQueryDto } from './dto/list-clients-query.dto';
import { UpdateClientDto } from './dto/update-client.dto';

@ApiTags('Clients')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Get()
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista clientes da organização com busca, filtro de status e paginação' })
  list(@CurrentOrg() org: OrganizationContext, @Query() query: ListClientsQueryDto) {
    return this.clientsService.list(org.id, query);
  }

  @Post()
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Cadastra um novo cliente respeitando o limite do plano' })
  create(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateClientDto,
  ) {
    return this.clientsService.create(org.id, user.id, dto);
  }

  @Get(':clientId')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Retorna detalhes do cliente, contadores e resumo de atividades' })
  findById(
    @CurrentOrg() org: OrganizationContext,
    @Param('clientId', ParseUUIDPipe) clientId: string,
  ) {
    return this.clientsService.findById(org.id, clientId);
  }

  @Patch(':clientId')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Atualiza dados cadastrais, redes sociais e identidade visual do cliente' })
  update(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clientId', ParseUUIDPipe) clientId: string,
    @Body() dto: UpdateClientDto,
  ) {
    return this.clientsService.update(org.id, user.id, clientId, dto);
  }

  @Post(':clientId/archive')
  @RequireRole(MemberRole.ADMIN)
  @ApiOperation({ summary: 'Arquiva um cliente ativo' })
  archive(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clientId', ParseUUIDPipe) clientId: string,
  ) {
    return this.clientsService.archive(org.id, user.id, clientId);
  }

  @Post(':clientId/restore')
  @RequireRole(MemberRole.ADMIN)
  @ApiOperation({ summary: 'Restaura um cliente arquivado (revalidando limite do plano)' })
  restore(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('clientId', ParseUUIDPipe) clientId: string,
  ) {
    return this.clientsService.restore(org.id, user.id, clientId);
  }
}
