import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { FULL_NAME_PATTERN } from '../../common/constants';

export class CreateUserDto {
  @ApiProperty({ example: 'Raunak Shalya', minLength: 1, maxLength: 100 })
  @IsNotEmpty()
  @Length(1, 100)
  @Matches(FULL_NAME_PATTERN, {
    message: 'fullName must contain only alphanumeric characters and spaces',
  })
  fullName!: string;

  @ApiProperty({ example: 24, minimum: 16, maximum: 100 })
  @IsInt()
  @Min(16)
  @Max(100)
  age!: number;

  @ApiPropertyOptional({
    example: '660e8400-e29b-41d4-a716-446655440001',
    format: 'uuid',
  })
  @IsOptional()
  @IsUUID('4')
  profilePhotoMediaId?: string;
}
