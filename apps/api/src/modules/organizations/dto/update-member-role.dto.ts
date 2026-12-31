import { ApiProperty } from '@nestjs/swagger';
import { MemberRole } from '@revisello/shared';
import { IsEnum } from 'class-validator';

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: Object.values(MemberRole), example: MemberRole.MANAGER })
  @IsEnum(MemberRole)
  role!: MemberRole;
}
