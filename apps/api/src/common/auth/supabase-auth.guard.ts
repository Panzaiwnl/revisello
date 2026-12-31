import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { JWTPayload, createRemoteJWKSet } from 'jose';
import { EnvConfig } from '../../config/env';
import { AuthenticatedUser, RequestWithAuth } from './current-user.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';

type JoseModule = typeof import('jose');

const importEsm = new Function('specifier', 'return import(specifier)') as <T>(
  specifier: string,
) => Promise<T>;

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  private josePromise: Promise<JoseModule> | null = null;
  private jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<EnvConfig, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException({
        code: 'MISSING_AUTH_TOKEN',
        message: 'Token de autenticação não informado.',
      });
    }

    const payload = await this.verifyToken(token);
    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload['email'] === 'string' ? payload['email'] : '';

    if (!sub || !email) {
      throw new UnauthorizedException({
        code: 'INVALID_AUTH_PAYLOAD',
        message: 'Token de autenticação inválido.',
      });
    }

    const userMetadata = payload['user_metadata'];
    let fullName = email.split('@')[0] ?? 'Usuário';
    if (userMetadata && typeof userMetadata === 'object') {
      const meta = userMetadata as Record<string, unknown>;
      if (typeof meta['full_name'] === 'string' && meta['full_name'].trim()) {
        fullName = meta['full_name'].trim();
      } else if (typeof meta['name'] === 'string' && meta['name'].trim()) {
        fullName = meta['name'].trim();
      }
    }

    const user: AuthenticatedUser = {
      id: sub,
      email: email.toLowerCase(),
      fullName,
    };

    request.user = user;
    return true;
  }

  private extractBearerToken(request: RequestWithAuth): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string') {
      return null;
    }
    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    return token.trim();
  }

  private getJose(): Promise<JoseModule> {
    if (!this.josePromise) {
      this.josePromise = importEsm<JoseModule>('jose');
    }
    return this.josePromise;
  }

  private async verifyToken(token: string): Promise<JWTPayload> {
    const jwtSecret = this.config.get('SUPABASE_JWT_SECRET', { infer: true });
    const supabaseUrl = this.config.get('SUPABASE_URL', { infer: true });

    try {
      const { createRemoteJWKSet, jwtVerify } = await this.getJose();

      if (jwtSecret) {
        const secretKey = new TextEncoder().encode(jwtSecret);
        const { payload } = await jwtVerify(token, secretKey);
        return payload;
      }

      if (supabaseUrl) {
        if (!this.jwks) {
          const jwksUrl = new URL('/auth/v1/.well-known/jwks.json', supabaseUrl);
          this.jwks = createRemoteJWKSet(jwksUrl);
        }
        const { payload } = await jwtVerify(token, this.jwks);
        return payload;
      }
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_AUTH_TOKEN',
        message: 'Sessão expirada ou token de autenticação inválido.',
      });
    }

    throw new UnauthorizedException({
      code: 'AUTH_NOT_CONFIGURED',
      message: 'Autenticação Supabase não configurada no servidor.',
    });
  }
}
