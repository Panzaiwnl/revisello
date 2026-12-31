import { Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista notificações internas do usuário na organização ativa' })
  list(@CurrentOrg() org: OrganizationContext, @CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.listForUser(org.id, user.id);
  }

  @Patch(':id/read')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Marca uma notificação específica como lida' })
  markAsRead(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notificationsService.markAsRead(org.id, user.id, id);
  }

  @Post('read-all')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Marca todas as notificações não lidas como lidas' })
  markAllAsRead(@CurrentOrg() org: OrganizationContext, @CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllAsRead(org.id, user.id);
  }
}
