import crypto from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { EnvConfig } from '../../../config/env';

@Injectable()
export class CronSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService<EnvConfig, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get('PUBLISHING_CRON_SECRET', { infer: true });
    if (!expected) {
      throw new UnauthorizedException({
        code: 'CRON_SECRET_NOT_CONFIGURED',
        message: 'Segredo de cron não configurado no servidor.',
      });
    }

    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'INVALID_CRON_AUTH',
        message: 'Token de cron ausente ou inválido.',
      });
    }

    const provided = authHeader.slice('Bearer '.length).trim();
    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');

    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new UnauthorizedException({
        code: 'INVALID_CRON_AUTH',
        message: 'Token de cron inválido.',
      });
    }

    return true;
  }
}
