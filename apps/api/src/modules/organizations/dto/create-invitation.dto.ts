import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { IsEmail, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

export class CreateInvitationDto {
  @ApiProperty({ example: 'designer@agencia.com.br' })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: Object.values(MemberRole), example: MemberRole.CREATOR })
  @IsEnum(MemberRole)
  role!: MemberRole;

  @ApiPropertyOptional({ example: 7, description: 'Validade do convite em dias (1 a 30)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  expiresInDays?: number;
}
