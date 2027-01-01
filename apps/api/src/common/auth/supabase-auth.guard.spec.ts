import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { EnvConfig } from '../../config/env';
import { RequestWithAuth } from './current-user.decorator';
import { SupabaseAuthGuard } from './supabase-auth.guard';

const USER_ID = '22222222-2222-4222-8222-222222222222';
const KEY_ID = 'test-key';

const signingKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const otherKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signToken(claims: Record<string, unknown>, privateKey: KeyObject): string {
  const content = `${encode({ alg: 'ES256', typ: 'JWT', kid: KEY_ID })}.${encode(claims)}`;
  const signature = sign('sha256', Buffer.from(content), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${content}.${signature.toString('base64url')}`;
}

describe('SupabaseAuthGuard', () => {
  // supabase-js shares the JWKS cache per project, so each test uses its own project URL.
  let projectCount = 0;
  let supabaseUrl: string;
  let guard: SupabaseAuthGuard;
  let reflector: { getAllAndOverride: jest.Mock };
  let fetchSpy: jest.SpyInstance;

  function validClaims(): Record<string, unknown> {
    const now = Math.floor(Date.now() / 1000);
    return {
      iss: `${supabaseUrl}/auth/v1`,
      aud: 'authenticated',
      sub: USER_ID,
      email: 'Ana@Example.com',
      role: 'authenticated',
      iat: now,
      exp: now + 3600,
      user_metadata: { full_name: 'Ana Silva' },
    };
  }

  async function authenticate(token?: string): Promise<Partial<RequestWithAuth>> {
    const request = {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    } as Partial<RequestWithAuth>;
    const context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    await guard.canActivate(context);
    return request;
  }

  beforeEach(() => {
    projectCount += 1;
    supabaseUrl = `https://project${projectCount}.supabase.test`;
    const env: Record<string, string> = {
      SUPABASE_URL: supabaseUrl,
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-test-key',
    };
    const jwk = {
      ...signingKeys.publicKey.export({ format: 'jwk' }),
      kid: KEY_ID,
      alg: 'ES256',
      use: 'sig',
      key_ops: ['verify'],
    };
    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
      if (String(input).endsWith('/auth/v1/.well-known/jwks.json')) {
        return new Response(JSON.stringify({ keys: [jwk] }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });
    reflector = { getAllAndOverride: jest.fn(() => false) };
    guard = new SupabaseAuthGuard(
      reflector as unknown as Reflector,
      { get: (key: string) => env[key] } as unknown as ConfigService<EnvConfig, true>,
    );
  });

  afterEach(() => fetchSpy.mockRestore());

  it('accepts a valid token and exposes the user', async () => {
    const request = await authenticate(signToken(validClaims(), signingKeys.privateKey));

    expect(request.user).toEqual({
      id: USER_ID,
      email: 'ana@example.com',
      fullName: 'Ana Silva',
    });
  });

  it('fetches the signing key once and never asks Supabase Auth about the user', async () => {
    const token = signToken(validClaims(), signingKeys.privateKey);

    await authenticate(token);
    await authenticate(token);
    await authenticate(token);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/.well-known/jwks.json');
  });

  it.each<[string, () => string]>([
    [
      'expired',
      () =>
        signToken(
          { ...validClaims(), exp: Math.floor(Date.now() / 1000) - 10 },
          signingKeys.privateKey,
        ),
    ],
    ['signed with another key', () => signToken(validClaims(), otherKeys.privateKey)],
    [
      'tampered with',
      () => {
        const [header, , signature] = signToken(validClaims(), signingKeys.privateKey).split('.');
        return `${header}.${encode({ ...validClaims(), sub: 'someone-else' })}.${signature}`;
      },
    ],
    [
      'issued by another project',
      () =>
        signToken(
          { ...validClaims(), iss: 'https://other.supabase.test/auth/v1' },
          signingKeys.privateKey,
        ),
    ],
    [
      'meant for another audience',
      () => signToken({ ...validClaims(), aud: 'other' }, signingKeys.privateKey),
    ],
    [
      'without an e-mail',
      () => signToken({ ...validClaims(), email: undefined }, signingKeys.privateKey),
    ],
    ['unsigned', () => `${encode({ alg: 'none', typ: 'JWT' })}.${encode(validClaims())}.`],
    ['malformed', () => 'not-a-jwt'],
  ])('rejects a token that is %s', async (_case, buildToken) => {
    await expect(authenticate(buildToken())).rejects.toThrow(UnauthorizedException);
  });

  it('rejects requests without a token and allows public routes', async () => {
    await expect(authenticate()).rejects.toThrow(UnauthorizedException);

    reflector.getAllAndOverride.mockReturnValue(true);
    await expect(authenticate()).resolves.toBeDefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
