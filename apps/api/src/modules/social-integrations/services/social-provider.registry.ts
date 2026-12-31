import { BadRequestException, Injectable } from '@nestjs/common';
import { SocialProvider } from '@revisello/shared';
import { SocialProviderAdapter } from '../interfaces/social-provider.interface';
import { FacebookProvider } from '../providers/facebook/facebook.provider';
import { InstagramProvider } from '../providers/instagram/instagram.provider';
import { LinkedInProvider } from '../providers/linkedin/linkedin.provider';

@Injectable()
export class SocialProviderRegistry {
  private readonly providers = new Map<SocialProvider, SocialProviderAdapter>();

  constructor(
    instagramProvider: InstagramProvider,
    facebookProvider: FacebookProvider,
    linkedInProvider: LinkedInProvider,
  ) {
    this.register(instagramProvider);
    this.register(facebookProvider);
    this.register(linkedInProvider);
  }

  register(adapter: SocialProviderAdapter): void {
    this.providers.set(adapter.provider, adapter);
  }

  get(provider: SocialProvider): SocialProviderAdapter {
    const adapter = this.providers.get(provider);
    if (!adapter) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_SOCIAL_PROVIDER',
        message: `O provedor ${provider} ainda não está disponível para integração.`,
      });
    }
    return adapter;
  }

  listSupported(): Array<{ provider: SocialProvider; configured: boolean }> {
    return Array.from(this.providers.entries()).map(([provider, adapter]) => ({
      provider,
      configured: adapter.isConfigured(),
    }));
  }
}
