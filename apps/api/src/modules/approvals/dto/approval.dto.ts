import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApprovalRequestStatus, ShareLinkScope } from '@revisello/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SendForApprovalDto {
  @ApiPropertyOptional({ example: '2026-03-20T18:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  createShareLink?: boolean;

  @ApiPropertyOptional({ default: 7, minimum: 1, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  expiresInDays?: number;

  @ApiPropertyOptional({ example: 'Aprovação Post Março' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  shareLinkLabel?: string;
}

export class CreateShareLinkDto {
  @ApiProperty()
  @IsUUID()
  clientId!: string;

  @ApiProperty({ enum: Object.values(ShareLinkScope), example: ShareLinkScope.CONTENT })
  @IsEnum(ShareLinkScope)
  scope!: ShareLinkScope;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  contentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  contentPlanId?: string;

  @ApiPropertyOptional({ example: 'Lote Semana 1' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;

  @ApiPropertyOptional({ default: 7, minimum: 1, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  expiresInDays?: number;
}

export class ListApprovalsQueryDto {
  @ApiPropertyOptional({ enum: Object.values(ApprovalRequestStatus) })
  @IsOptional()
  @IsEnum(ApprovalRequestStatus)
  status?: ApprovalRequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  overdueOnly?: boolean;
}
