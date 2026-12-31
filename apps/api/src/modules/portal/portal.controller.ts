import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public } from '../../common/auth/public.decorator';
import {
  PortalApproveDto,
  PortalCommentDto,
  PortalRequestChangesDto,
} from './dto/portal.dto';
import { PortalService } from './portal.service';

@ApiTags('Public Approval Portal')
@Public()
@Throttle({ default: { ttl: 60000, limit: 60 } })
@Controller('public/portal/:token')
export class PortalController {
  constructor(private readonly portalService: PortalService) {}

  @Get()
  @ApiOperation({ summary: 'Obtém conteúdos, mídias assinadas e comentários públicos do link' })
  getPortal(@Param('token') token: string) {
    return this.portalService.getPortalData(token);
  }

  @Post('contents/:contentId/approve')
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @ApiOperation({ summary: 'Aprova uma versão específica do conteúdo via portal externo' })
  approve(
    @Param('token') token: string,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: PortalApproveDto,
    @Req() req: Request,
  ) {
    return this.portalService.approveContent(token, contentId, dto, {
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    });
  }

  @Post('contents/:contentId/request-changes')
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @ApiOperation({ summary: 'Solicita alterações em uma versão específica do conteúdo' })
  requestChanges(
    @Param('token') token: string,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: PortalRequestChangesDto,
    @Req() req: Request,
  ) {
    return this.portalService.requestChanges(token, contentId, dto, {
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    });
  }

  @Post('contents/:contentId/comments')
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @ApiOperation({ summary: 'Adiciona comentário externo do cliente via portal' })
  addComment(
    @Param('token') token: string,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: PortalCommentDto,
  ) {
    return this.portalService.addComment(token, contentId, dto);
  }
}
