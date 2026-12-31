import { InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../config/env';
import { TokenCryptoService } from './token-crypto.service';

describe('TokenCryptoService', () => {
  const validHexKey = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  function makeService(key?: string) {
    const config = {
      get: jest.fn(() => key),
    } as unknown as ConfigService<EnvConfig, true>;
    return new TokenCryptoService(config);
  }

  it('encrypts and decrypts tokens with unique random IVs', () => {
    const service = makeService(validHexKey);
    const enc1 = service.encrypt('super-secret-oauth-token');
    const enc2 = service.encrypt('super-secret-oauth-token');

    expect(enc1).not.toBe('super-secret-oauth-token');
    expect(enc1).not.toBe(enc2);
    expect(service.decrypt(enc1)).toBe('super-secret-oauth-token');
    expect(service.decrypt(enc2)).toBe('super-secret-oauth-token');
  });

  it('rejects tampered ciphertext', () => {
    const service = makeService(validHexKey);
    const encrypted = service.encrypt('token-value');
    const parts = encrypted.split(':');
    parts[3] = `${parts[3]}x`;
    expect(() => service.decrypt(parts.join(':'))).toThrow();
  });

  it('throws when encryption key is not configured', () => {
    const service = makeService(undefined);
    expect(() => service.encrypt('abc')).toThrow(InternalServerErrorException);
  });
});
