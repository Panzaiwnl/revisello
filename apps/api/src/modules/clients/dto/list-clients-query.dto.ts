import { ApiPropertyOptional } from '@nestjs/swagger';
import { ClientStatus } from '@revisello/shared';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ListClientsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'Busca por nome, empresa, e-mail ou segmento' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: [ClientStatus.ACTIVE, ClientStatus.ARCHIVED, 'ALL'] })
  @IsOptional()
  @IsIn([ClientStatus.ACTIVE, ClientStatus.ARCHIVED, 'ALL'])
  status?: ClientStatus | 'ALL';
}
