import { Injectable, NotFoundException } from '@nestjs/common';
import { CommentType } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateCommentDto } from './dto/comment.dto';

@Injectable()
export class CommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForContent(
    organizationId: string,
    contentId: string,
    filters: { contentVersionId?: string; type?: CommentType },
  ) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
      select: { id: true },
    });

    if (!content) {
      throw new NotFoundException({
        code: 'CONTENT_NOT_FOUND',
        message: 'Conteúdo não encontrado nesta organização.',
      });
    }

    return this.prisma.comment.findMany({
      where: {
        organizationId,
        contentId: content.id,
        ...(filters.contentVersionId ? { contentVersionId: filters.contentVersionId } : {}),
        ...(filters.type ? { type: filters.type } : {}),
      },
      include: {
        authorProfile: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
        contentVersion: {
          select: { id: true, versionNumber: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(
    organizationId: string,
    actorId: string,
    contentId: string,
    dto: CreateCommentDto,
  ) {
    const content = await this.prisma.content.findFirst({
      where: { id: contentId, organizationId },
      select: { id: true, currentVersionId: true, title: true },
    });

    if (!content) {
      throw new NotFoundException({
        code: 'CONTENT_NOT_FOUND',
        message: 'Conteúdo não encontrado nesta organização.',
      });
    }

    const versionId = dto.contentVersionId ?? content.currentVersionId;
    if (!versionId) {
      throw new NotFoundException({
        code: 'CONTENT_VERSION_NOT_FOUND',
        message: 'Versão do conteúdo não encontrada.',
      });
    }

    const commentType = dto.type ?? CommentType.INTERNAL;

    const comment = await this.prisma.comment.create({
      data: {
        organizationId,
        contentId: content.id,
        contentVersionId: versionId,
        type: commentType,
        body: dto.body.trim(),
        authorProfileId: actorId,
      },
      include: {
        authorProfile: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
        contentVersion: {
          select: { id: true, versionNumber: true },
        },
      },
    });

    await this.prisma.activityLog.create({
      data: {
        organizationId,
        actorProfileId: actorId,
        action: 'COMMENT_CREATED',
        entityType: 'CONTENT',
        entityId: content.id,
        contentVersionId: versionId,
        metadata: { commentId: comment.id, type: commentType },
      },
    });

    return comment;
  }
}
