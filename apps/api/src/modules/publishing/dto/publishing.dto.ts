import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SocialPublicationStatus } from '@revisello/shared';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreatePublicationsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  contentId!: string;

  @ApiProperty({ format: 'uuid', description: 'Versão exata aprovada do conteúdo' })
  @IsUUID()
  contentVersionId!: string;

  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  socialAccountIds!: string[];

  @ApiPropertyOptional({
    description: 'Data/hora ISO UTC para agendamento. Omita para publicação imediata.',
    example: '2026-12-31T18:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional({ example: 'America/Sao_Paulo' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}

export class ValidatePublicationsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  contentId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  contentVersionId!: string;

  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  socialAccountIds!: string[];
}

export class ListPublicationsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  contentId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @ApiPropertyOptional({ enum: SocialPublicationStatus })
  @IsOptional()
  @IsEnum(SocialPublicationStatus)
  status?: SocialPublicationStatus;
}
