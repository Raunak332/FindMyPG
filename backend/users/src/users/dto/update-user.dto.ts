import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { FULL_NAME_PATTERN } from '../../common/constants';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Raunak Shalya', minLength: 1, maxLength: 100 })
  @IsOptional()
  @Length(1, 100)
  @Matches(FULL_NAME_PATTERN, {
    message: 'fullName must contain only alphanumeric characters and spaces',
  })
  fullName?: string;

  @ApiPropertyOptional({ example: 24, minimum: 16, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(16)
  @Max(100)
  age?: number;

  @ApiPropertyOptional({
    example: '660e8400-e29b-41d4-a716-446655440001',
    format: 'uuid',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsUUID('4')
  profilePhotoMediaId?: string | null;
}
