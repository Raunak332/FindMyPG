import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  MAX_PG_AMENITIES,
  MAX_PG_DESCRIPTION_LENGTH,
  MAX_PG_IMAGES,
} from '../../common/constants';
import { CreatePgRoomDto } from './create-pg.dto';

export class PgImagesUpdateDto {
  @ApiPropertyOptional({ type: [String], format: 'uuid', maxItems: MAX_PG_IMAGES })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_PG_IMAGES)
  @IsUUID('4', { each: true })
  add?: string[];

  @ApiPropertyOptional({ type: [String], format: 'uuid', maxItems: MAX_PG_IMAGES })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_PG_IMAGES)
  @IsUUID('4', { each: true })
  remove?: string[];
}

export class UpdatePgDto {
  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  pgName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PG_DESCRIPTION_LENGTH)
  pgDescription?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  cityId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  contactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPhone?: string;

  @ApiPropertyOptional({ type: [Number], maxItems: MAX_PG_AMENITIES })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_PG_AMENITIES)
  @IsInt({ each: true })
  amenityIds?: number[];

  @ApiPropertyOptional({ type: [CreatePgRoomDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePgRoomDto)
  rooms?: CreatePgRoomDto[];

  @ApiPropertyOptional({ type: PgImagesUpdateDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PgImagesUpdateDto)
  images?: PgImagesUpdateDto;
}
