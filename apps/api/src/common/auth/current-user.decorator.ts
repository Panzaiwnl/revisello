import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
}

export interface RequestWithAuth extends Request {
  user?: AuthenticatedUser;
  orgContext?: {
    id: string;
    role: import('@revisello/shared').MemberRole;
    memberId: string;
  };
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<RequestWithAuth>();
    if (!request.user) {
      throw new Error('Authenticated user not found on request');
    }
    return request.user;
  },
);
