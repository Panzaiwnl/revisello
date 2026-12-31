import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasMinimumRole, MemberRole } from '@revisello/shared';
import { RequestWithAuth } from '../auth/current-user.decorator';
import { MINIMUM_ROLE_KEY } from './organization.decorators';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const minimumRole = this.reflector.getAllAndOverride<MemberRole | undefined>(
      MINIMUM_ROLE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!minimumRole) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const orgContext = request.orgContext;

    if (!orgContext || !hasMinimumRole(orgContext.role, minimumRole)) {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_ROLE',
        message: 'Você não possui permissão para realizar esta ação nesta organização.',
      });
    }

    return true;
  }
}
