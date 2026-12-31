import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CommentType, MemberRole } from '@revisello/shared';
import { AuthenticatedUser, CurrentUser } from '../../common/auth/current-user.decorator';
import {
  CurrentOrg,
  OrganizationContext,
  RequireRole,
} from '../../common/tenancy/organization.decorators';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/comment.dto';

@ApiTags('Comments')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('contents/:contentId/comments')
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get()
  @RequireRole(MemberRole.VIEWER)
  @ApiOperation({ summary: 'Lista comentários internos e externos do conteúdo' })
  list(
    @CurrentOrg() org: OrganizationContext,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Query('contentVersionId') contentVersionId?: string,
    @Query('type') type?: CommentType,
  ) {
    return this.commentsService.listForContent(org.id, contentId, { contentVersionId, type });
  }

  @Post()
  @RequireRole(MemberRole.CREATOR)
  @ApiOperation({ summary: 'Adiciona comentário interno ou externo ao conteúdo' })
  create(
    @CurrentOrg() org: OrganizationContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('contentId', ParseUUIDPipe) contentId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.create(org.id, user.id, contentId, dto);
  }
}
