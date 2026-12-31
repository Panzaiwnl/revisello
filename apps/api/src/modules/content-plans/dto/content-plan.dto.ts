import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContentPlanStatus } from '@revisello/shared';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateContentPlanDto {
  @ApiProperty({ example: '11111111-1111-4111-8111-111111111111' })
  @IsUUID()
  clientId!: string;

  @ApiProperty({ example: 'Planejamento Março 2026' })
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  title!: string;

  @ApiPropertyOptional({ example: 'Campanha de lançamento de outono.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ example: '2026-03-01T00:00:00.000Z' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ example: '2026-03-31T23:59:59.000Z' })
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional({ enum: Object.values(ContentPlanStatus) })
  @IsOptional()
  @IsEnum(ContentPlanStatus)
  status?: ContentPlanStatus;
}

export class UpdateContentPlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ enum: Object.values(ContentPlanStatus) })
  @IsOptional()
  @IsEnum(ContentPlanStatus)
  status?: ContentPlanStatus;
}
