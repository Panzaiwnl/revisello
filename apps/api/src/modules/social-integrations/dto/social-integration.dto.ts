import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SocialProvider } from '@revisello/shared';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class StartOAuthDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  clientId!: string;

  @ApiProperty({ enum: SocialProvider })
  @IsEnum(SocialProvider)
  provider!: SocialProvider;

  @ApiPropertyOptional({
    description: 'Caminho relativo do frontend para redirecionamento após o callback',
    example: '/app/clients/123',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  redirectPath?: string;
}

export class ListSocialAccountsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @ApiPropertyOptional({ enum: SocialProvider })
  @IsOptional()
  @IsEnum(SocialProvider)
  provider?: SocialProvider;
}

export class OAuthCallbackQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  error?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  error_description?: string;
}
