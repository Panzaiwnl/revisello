import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class PortalApproveDto {
  @ApiProperty()
  @IsUUID()
  contentVersionId!: string;

  @ApiProperty({ example: 'Mariana Costa' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  approverName!: string;

  @ApiPropertyOptional({ example: 'mariana@cafeaurora.com.br' })
  @IsOptional()
  @IsEmail()
  approverEmail?: string;

  @ApiPropertyOptional({ example: 'Aprovado! Pode seguir para agendamento.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;
}

export class PortalRequestChangesDto {
  @ApiProperty()
  @IsUUID()
  contentVersionId!: string;

  @ApiProperty({ example: 'Mariana Costa' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  approverName!: string;

  @ApiPropertyOptional({ example: 'mariana@cafeaurora.com.br' })
  @IsOptional()
  @IsEmail()
  approverEmail?: string;

  @ApiProperty({ example: 'Por favor, trocar a foto do slide 2 e reduzir a legenda.' })
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  feedback!: string;
}

export class PortalCommentDto {
  @ApiProperty()
  @IsUUID()
  contentVersionId!: string;

  @ApiProperty({ example: 'Mariana Costa' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  authorName!: string;

  @ApiPropertyOptional({ example: 'mariana@cafeaurora.com.br' })
  @IsOptional()
  @IsEmail()
  authorEmail?: string;

  @ApiProperty({ example: 'Adorei o tom da legenda!' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}
