import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CommentType } from '@revisello/shared';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateCommentDto {
  @ApiProperty({ example: 'Ajustei o contraste do título no slide 2.' })
  @IsString()
  @MinLength(1)
  @MaxLength(3000)
  body!: string;

  @ApiPropertyOptional({
    enum: [CommentType.INTERNAL, CommentType.EXTERNAL],
    default: CommentType.INTERNAL,
  })
  @IsOptional()
  @IsIn([CommentType.INTERNAL, CommentType.EXTERNAL])
  type?: typeof CommentType.INTERNAL | typeof CommentType.EXTERNAL;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  contentVersionId?: string;
}
