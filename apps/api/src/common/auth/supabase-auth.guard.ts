import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { createClient, type JwtPayload, type SupabaseClient } from '@supabase/supabase-js';
import { EnvConfig } from '../../config/env';
import { AuthenticatedUser, RequestWithAuth } from './current-user.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';

const USER_AUDIENCE = 'authenticated';

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  private readonly logger = new Logger(SupabaseAuthGuard.name);
  private readonly supabase: SupabaseClient | null;
  private readonly issuer: string | null;

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<EnvConfig, true>,
  ) {
    const supabaseUrl = this.config.get('SUPABASE_URL', { infer: true });
    const serviceRoleKey = this.config.get('SUPABASE_SERVICE_ROLE_KEY', { infer: true });

    this.supabase =
      supabaseUrl && serviceRoleKey
        ? createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;
    this.issuer = supabaseUrl ? `${supabaseUrl.replace(/\/+$/, '')}/auth/v1` : null;
  }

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

    const claims = await this.verifyToken(token);
    const sub = typeof claims.sub === 'string' ? claims.sub : '';
    const email = typeof claims.email === 'string' ? claims.email : '';

    if (!sub || !email) {
      throw new UnauthorizedException({
        code: 'INVALID_AUTH_PAYLOAD',
        message: 'Token de autenticação inválido.',
      });
    }

    const userMetadata: unknown = claims.user_metadata;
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

  /**
   * Verifies the JWT locally against the project's cached JWKS, avoiding a request to Supabase Auth
   * on every call. A signed-out or banned user therefore keeps access until the token expires;
   * organization membership is still checked in the database on every request.
   */
  private async verifyToken(token: string): Promise<JwtPayload> {
    if (!this.supabase) {
      throw new UnauthorizedException({
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Autenticação Supabase não configurada no servidor.',
      });
    }

    try {
      const { data, error } = await this.supabase.auth.getClaims(token);
      const rejection = data ? this.findInvalidClaim(data.claims) : (error?.message ?? 'no claims');
      if (!data || rejection) {
        this.logger.warn(`Supabase token verification failed: ${rejection}`);
        throw new UnauthorizedException({
          code: 'INVALID_AUTH_TOKEN',
          message: 'Sessão expirada ou token de autenticação inválido.',
        });
      }
      return data.claims;
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      this.logger.warn(
        `Unexpected error verifying Supabase token: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new UnauthorizedException({
        code: 'INVALID_AUTH_TOKEN',
        message: 'Sessão expirada ou token de autenticação inválido.',
      });
    }
  }

  /** getClaims checks the signature and `exp` only; issuer and audience are checked here. */
  private findInvalidClaim(claims: JwtPayload): string | null {
    if (claims.iss !== this.issuer) return 'unexpected issuer';
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    return audiences.includes(USER_AUDIENCE) ? null : 'unexpected audience';
  }
}
