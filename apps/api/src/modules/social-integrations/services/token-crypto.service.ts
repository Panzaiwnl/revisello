import crypto from 'node:crypto';
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

@Injectable()
export class TokenCryptoService {
  private readonly keyBuffer: Buffer | null;

  constructor(private readonly config: ConfigService<EnvConfig, true>) {
    const rawKey = this.config.get('SOCIAL_TOKEN_ENCRYPTION_KEY', { infer: true });
    if (!rawKey) {
      this.keyBuffer = null;
      return;
    }

    if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
      this.keyBuffer = Buffer.from(rawKey, 'hex');
    } else {
      this.keyBuffer = crypto.createHash('sha256').update(rawKey, 'utf8').digest();
    }
  }

  private getKey(): Buffer {
    if (!this.keyBuffer) {
      throw new InternalServerErrorException({
        code: 'ENCRYPTION_KEY_NOT_CONFIGURED',
        message: 'Chave de criptografia de tokens sociais não configurada no servidor.',
      });
    }
    return this.keyBuffer;
  }

  encrypt(plaintext: string): string {
    const key = this.getKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH,
    });

    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return `v1:${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
  }

  decrypt(payload: string): string {
    const key = this.getKey();
    const parts = payload.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') {
      throw new InternalServerErrorException({
        code: 'INVALID_ENCRYPTED_TOKEN',
        message: 'Formato de credencial criptografada inválido.',
      });
    }

    const iv = Buffer.from(parts[1]!, 'base64url');
    const authTag = Buffer.from(parts[2]!, 'base64url');
    const ciphertext = Buffer.from(parts[3]!, 'base64url');

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH,
    });
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  }
}
