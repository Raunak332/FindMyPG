import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_DEPOSIT,
  MAX_MONTHLY_RENT,
  MAX_PG_AMENITIES,
  MAX_PG_IMAGES,
  MAX_ROOMS_PER_TYPE,
  ROOM_TYPE,
  type RoomTypeValue,
} from '../../common/constants';
import { PaginationQueryDto } from '../../common/pagination/pagination.util';
import { PgImagesUpdateDto } from '../../pg/dto/update-pg.dto';

/** One room type's live-editable numbers. Omitted fields stay unchanged. */
export class OwnerRoomUpdateDto {
  @ApiProperty({ enum: ['SINGLE', 'DOUBLE', 'TRIPLE'] })
  @IsEnum(ROOM_TYPE)
  roomType!: RoomTypeValue;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_MONTHLY_RENT)
  monthlyRent?: number;

  @ApiPropertyOptional({ minimum: 0, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_DEPOSIT)
  deposit?: number | null;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS_PER_TYPE)
  totalRooms?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS_PER_TYPE)
  availableRooms?: number;
}

export class OwnerRoomsUpdateDto {
  @ApiProperty({ type: [OwnerRoomUpdateDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => OwnerRoomUpdateDto)
  rooms!: OwnerRoomUpdateDto[];
}

export class OwnerAmenitiesUpdateDto {
  @ApiProperty({ type: [Number], maxItems: MAX_PG_AMENITIES })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_PG_AMENITIES)
  @IsInt({ each: true })
  amenityIds!: number[];
}

export class OwnerPauseDto {
  @ApiProperty()
  @IsBoolean()
  paused!: boolean;
}

/** Fields that need admin approval before they go live. */
export class OwnerDetailsChangeDto {
  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  pgName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  pgDescription?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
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
  @IsNotEmpty()
  @MaxLength(100)
  contactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  contactPhone?: string;

  @ApiPropertyOptional({ type: PgImagesUpdateDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PgImagesUpdateDto)
  images?: PgImagesUpdateDto;

  @ApiPropertyOptional({ maxLength: 500, description: 'Note for the reviewer' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class OwnerNewPgRoomDto {
  @ApiProperty({ enum: ['SINGLE', 'DOUBLE', 'TRIPLE'] })
  @IsEnum(ROOM_TYPE)
  roomType!: RoomTypeValue;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS_PER_TYPE)
  totalRooms!: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS_PER_TYPE)
  availableRooms!: number;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(MAX_MONTHLY_RENT)
  monthlyRent!: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_DEPOSIT)
  deposit?: number;
}

export class OwnerNewPgDto {
  @ApiProperty({ maxLength: 200 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  pgName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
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

  @ApiProperty({ type: [OwnerNewPgRoomDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => OwnerNewPgRoomDto)
  rooms!: OwnerNewPgRoomDto[];

  @ApiPropertyOptional({ type: [String], format: 'uuid', maxItems: MAX_PG_IMAGES })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_PG_IMAGES)
  @IsUUID('4', { each: true })
  mediaIds?: string[];

  @ApiPropertyOptional({ maxLength: 500, description: 'Note for the reviewer' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export const CHANGE_REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;

export class ChangeRequestListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CHANGE_REQUEST_STATUSES })
  @IsOptional()
  @IsIn(CHANGE_REQUEST_STATUSES)
  status?: (typeof CHANGE_REQUEST_STATUSES)[number];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class RejectChangeRequestDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class AdminPgListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Matches PG name or address (case-insensitive)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class OwnerIdsQueryDto {
  @ApiProperty({ description: 'Comma-separated owner ids (max 100)' })
  @IsString()
  ownerIds!: string;
}
