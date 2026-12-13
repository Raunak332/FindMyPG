import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_PG_AMENITIES,
  MAX_PG_IMAGES,
  ROOM_TYPE,
  type RoomTypeValue,
} from '../../common/constants';

export class CreatePgRoomDto {
  @ApiProperty({ enum: ['SINGLE', 'DOUBLE', 'TRIPLE'] })
  @IsEnum(ROOM_TYPE)
  roomType!: RoomTypeValue;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  totalRooms!: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  availableRooms!: number;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  monthlyRent!: number;

  @ApiPropertyOptional({ minimum: 0, description: 'Security deposit (INR)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  deposit?: number;
}

export class CreatePgDto {
  @ApiProperty({ maxLength: 200 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  pgName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pgDescription?: string;

  @ApiProperty({ maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  address!: string;

  @ApiProperty()
  @IsInt()
  cityId!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @ApiProperty({ maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  contactName!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  contactPhone!: string;

  @ApiProperty({ type: [Number], maxItems: MAX_PG_AMENITIES })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_PG_AMENITIES)
  @IsInt({ each: true })
  amenityIds!: number[];

  @ApiProperty({ type: [CreatePgRoomDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePgRoomDto)
  rooms!: CreatePgRoomDto[];

  @ApiPropertyOptional({ type: [String], format: 'uuid', maxItems: MAX_PG_IMAGES })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_PG_IMAGES)
  @IsUUID('4', { each: true })
  mediaIds?: string[];
}
