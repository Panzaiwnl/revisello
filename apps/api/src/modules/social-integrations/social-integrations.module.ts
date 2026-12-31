import { Module } from '@nestjs/common';
import { SocialIntegrationsController } from './controllers/social-integrations.controller';
import { SocialOAuthCallbackController } from './controllers/social-oauth-callback.controller';
import { FacebookProvider } from './providers/facebook/facebook.provider';
import { InstagramProvider } from './providers/instagram/instagram.provider';
import { LinkedInProvider } from './providers/linkedin/linkedin.provider';
import { OAuthStateService } from './services/oauth-state.service';
import { SocialAccountsService } from './services/social-accounts.service';
import { SocialProviderRegistry } from './services/social-provider.registry';
import { TokenCryptoService } from './services/token-crypto.service';

@Module({
  controllers: [SocialIntegrationsController, SocialOAuthCallbackController],
  providers: [
    TokenCryptoService,
    OAuthStateService,
    InstagramProvider,
    FacebookProvider,
    LinkedInProvider,
    SocialProviderRegistry,
    SocialAccountsService,
  ],
  exports: [
    TokenCryptoService,
    SocialProviderRegistry,
    SocialAccountsService,
  ],
})
export class SocialIntegrationsModule {}
