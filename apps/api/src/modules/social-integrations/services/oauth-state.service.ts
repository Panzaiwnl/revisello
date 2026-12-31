import crypto from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { SocialProvider } from '@revisello/shared';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { TokenCryptoService } from './token-crypto.service';

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export interface CreatedOAuthState {
  state: string;
  codeChallenge?: string;
  expiresAt: Date;
}

export interface ConsumedOAuthState {
  organizationId: string;
  clientId: string;
  userId: string;
  provider: SocialProvider;
  codeVerifier?: string;
  redirectPath?: string | null;
}

@Injectable()
export class OAuthStateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenCrypto: TokenCryptoService,
  ) {}

  hashState(state: string): string {
    return crypto.createHash('sha256').update(state).digest('hex');
  }

  async create(params: {
    organizationId: string;
    clientId: string;
    userId: string;
    provider: SocialProvider;
    usePkce: boolean;
    redirectPath?: string;
  }): Promise<CreatedOAuthState> {
    const state = crypto.randomBytes(32).toString('base64url');
    const stateHash = this.hashState(state);
    const expiresAt = new Date(Date.now() + OAUTH_STATE_TTL_MS);

    let encryptedCodeVerifier: string | null = null;
    let codeChallenge: string | undefined;

    if (params.usePkce) {
      const verifier = crypto.randomBytes(32).toString('base64url');
      encryptedCodeVerifier = this.tokenCrypto.encrypt(verifier);
      codeChallenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    }

    await this.prisma.oAuthState.create({
      data: {
        organizationId: params.organizationId,
        clientId: params.clientId,
        userId: params.userId,
        provider: params.provider,
        stateHash,
        encryptedCodeVerifier,
        redirectPath: params.redirectPath ?? null,
        expiresAt,
      },
    });

    return {
      state,
      codeChallenge,
      expiresAt,
    };
  }

  async consume(state: string, expectedProvider: SocialProvider): Promise<ConsumedOAuthState> {
    if (!state || state.trim().length < 16) {
      throw new BadRequestException({
        code: 'INVALID_OAUTH_STATE',
        message: 'Parâmetro state OAuth inválido.',
      });
    }

    const stateHash = this.hashState(state.trim());
    const record = await this.prisma.oAuthState.findUnique({
      where: { stateHash },
    });

    if (!record) {
      throw new BadRequestException({
        code: 'INVALID_OAUTH_STATE',
        message: 'Sessão OAuth inválida ou não encontrada.',
      });
    }

    if (record.provider !== expectedProvider) {
      throw new BadRequestException({
        code: 'OAUTH_PROVIDER_MISMATCH',
        message: 'Provedor OAuth não corresponde ao estado iniciado.',
      });
    }

    if (record.consumedAt) {
      throw new BadRequestException({
        code: 'OAUTH_STATE_ALREADY_USED',
        message: 'Esta autorização OAuth já foi utilizada.',
      });
    }

    if (record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException({
        code: 'OAUTH_STATE_EXPIRED',
        message: 'A sessão de autorização OAuth expirou. Tente conectar novamente.',
      });
    }

    await this.prisma.oAuthState.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });

    const codeVerifier = record.encryptedCodeVerifier
      ? this.tokenCrypto.decrypt(record.encryptedCodeVerifier)
      : undefined;

    return {
      organizationId: record.organizationId,
      clientId: record.clientId,
      userId: record.userId,
      provider: record.provider as SocialProvider,
      codeVerifier,
      redirectPath: record.redirectPath,
    };
  }
}
