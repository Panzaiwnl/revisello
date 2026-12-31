import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MemberRole, MemberStatus } from '@revisello/shared';
import { RequestWithAuth } from '../auth/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { MINIMUM_ROLE_KEY, REQUIRE_ORG_KEY } from './organization.decorators';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class OrganizationContextGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requireOrg = this.reflector.getAllAndOverride<boolean>(REQUIRE_ORG_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const minimumRole = this.reflector.getAllAndOverride<MemberRole | undefined>(
      MINIMUM_ROLE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requireOrg && !minimumRole) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException({
        code: 'MISSING_USER_CONTEXT',
        message: 'Usuário autenticado não encontrado.',
      });
    }

    const rawOrgId = request.headers['x-organization-id'];
    const organizationId = typeof rawOrgId === 'string' ? rawOrgId.trim() : '';

    if (!organizationId || !UUID_REGEX.test(organizationId)) {
      throw new BadRequestException({
        code: 'INVALID_ORGANIZATION_HEADER',
        message: 'Cabeçalho X-Organization-Id inválido ou ausente.',
      });
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_profileId: {
          organizationId,
          profileId: user.id,
        },
      },
      select: {
        id: true,
        role: true,
        status: true,
      },
    });

    if (!membership || membership.status !== MemberStatus.ACTIVE) {
      throw new ForbiddenException({
        code: 'ORGANIZATION_ACCESS_DENIED',
        message: 'Você não possui acesso ativo a esta organização.',
      });
    }

    request.orgContext = {
      id: organizationId,
      role: membership.role as MemberRole,
      memberId: membership.id,
    };

    return true;
  }
}
