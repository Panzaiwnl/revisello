import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateClientDto {
  @ApiProperty({ example: 'Café Aurora' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'Café Aurora Torrefação Ltda' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  companyName?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/cafe-aurora.png' })
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  logoUrl?: string;

  @ApiPropertyOptional({ example: 'contato@cafeaurora.com.br' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '(11) 99999-8888' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional({ example: 'Alimentos e Bebidas' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  segment?: string;

  @ApiPropertyOptional({
    example: {
      instagram: '@cafeaurora',
      facebook: 'https://facebook.com/cafeaurora',
      linkedin: '',
      tiktok: '@cafeaurora',
      website: 'https://cafeaurora.com.br',
    },
  })
  @IsOptional()
  @IsObject()
  socialLinks?: Record<string, string>;

  @ApiPropertyOptional({
    example: {
      primaryColor: '#4F46E5',
      secondaryColor: '#F59E0B',
      fonts: 'Inter, Playfair Display',
      guidelines: 'Tom acolhedor e sofisticado',
    },
  })
  @IsOptional()
  @IsObject()
  brandIdentity?: Record<string, string>;

  @ApiPropertyOptional({ example: 'Aprovações preferencialmente às quartas-feiras.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
