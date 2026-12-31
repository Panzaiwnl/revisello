import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { ListMediaQueryDto, PresignMediaDto } from './dto/media.dto';
import { MediaService } from './media.service';

@ApiTags('Media & Library')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Get()
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista biblioteca de arquivos da organização com URLs assinadas' })
  list(@CurrentOrg() org: OrganizationContext, @Query() query: ListMediaQueryDto) {
    return this.mediaService.list(org.id, query);
  }

  @Post('presign')
  @RequireRole(MemberRole.CREATOR)
  @ApiOperation({ summary: 'Gera URL assinada de upload direto para o Supabase Storage' })
  presign(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PresignMediaDto,
  ) {
    return this.mediaService.presignUpload(org.id, user.id, dto);
  }

  @Post(':assetId/confirm')
  @RequireRole(MemberRole.CREATOR)
  @ApiOperation({ summary: 'Confirma upload concluído e contabiliza armazenamento da organização' })
  confirm(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.mediaService.confirmUpload(org.id, user.id, assetId);
  }

  @Get(':assetId/url')
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Gera URL assinada temporária de leitura/download' })
  getSignedUrl(
    @CurrentOrg() org: OrganizationContext,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.mediaService.getSignedUrl(org.id, assetId);
  }

  @Delete(':assetId')
  @RequireRole(MemberRole.MANAGER)
  @ApiOperation({ summary: 'Remove arquivo do Supabase Storage e marca como excluído' })
  remove(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.mediaService.delete(org.id, user.id, assetId);
  }
}
