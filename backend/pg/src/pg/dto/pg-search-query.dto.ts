import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination.util';
import { AVAILABILITY_FILTER, type AvailabilityFilterValue } from '../../common/constants';

export class PgSearchQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  cityId?: number;

  @ApiPropertyOptional({ enum: ['SINGLE', 'DOUBLE', 'TRIPLE'] })
  @IsOptional()
  @IsEnum(['SINGLE', 'DOUBLE', 'TRIPLE'])
  roomType?: string;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minRent?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxRent?: number;

  @ApiPropertyOptional({ description: 'Comma-separated amenity IDs', example: '1,2,3' })
  @IsOptional()
  amenityIds?: string;

  @ApiPropertyOptional({ enum: AVAILABILITY_FILTER })
  @IsOptional()
  @IsEnum(AVAILABILITY_FILTER)
  availability?: AvailabilityFilterValue;

  @ApiPropertyOptional({ example: 'startingRent,asc' })
  @IsOptional()
  sort?: string;
}

export function parseAmenityIds(value?: string): number[] {
  if (!value?.trim()) {
    return [];
  }
  return value.split(',').map((part) => Number(part.trim()));
}
