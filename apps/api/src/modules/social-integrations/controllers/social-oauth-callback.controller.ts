import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../../common/auth/public.decorator';
import { OAuthCallbackQueryDto } from '../dto/social-integration.dto';
import { SocialAccountsService } from '../services/social-accounts.service';

@ApiTags('Social Integrations OAuth Callback')
@Controller('social-integrations/callback')
export class SocialOAuthCallbackController {
  constructor(private readonly socialAccountsService: SocialAccountsService) {}

  @Public()
  @Get(':provider')
  @ApiOperation({ summary: 'Callback OAuth 2.0 oficial das plataformas sociais' })
  async handleCallback(
    @Param('provider') provider: string,
    @Query() query: OAuthCallbackQueryDto,
    @Res() res: Response,
  ) {
    const { redirectUrl } = await this.socialAccountsService.handleOAuthCallback(provider, query);
    return res.redirect(302, redirectUrl);
  }
}
