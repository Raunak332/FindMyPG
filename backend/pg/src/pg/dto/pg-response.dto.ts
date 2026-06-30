import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PgAmenityItemDto {
  @ApiProperty()
  amenityId!: number;

  @ApiProperty()
  name!: string;
}

export class PgListItemDto {
  @ApiProperty({ format: 'uuid' })
  pgId!: string;

  @ApiProperty()
  pgName!: string;

  @ApiProperty()
  cityId!: number;

  @ApiProperty()
  cityName!: string;

  @ApiProperty()
  address!: string;

  @ApiPropertyOptional()
  thumbnailUrl?: string;

  @ApiProperty()
  startingRent!: number;

  @ApiProperty({ type: [PgAmenityItemDto] })
  amenities!: PgAmenityItemDto[];

  @ApiProperty()
  hasAvailability!: boolean;
}

export class PgRoomResponseDto {
  @ApiProperty({ format: 'uuid' })
  roomId!: string;

  @ApiProperty()
  roomType!: string;

  @ApiProperty()
  totalRooms!: number;

  @ApiProperty()
  availableRooms!: number;

  @ApiProperty()
  monthlyRent!: number;
}

export class PgImageResponseDto {
  @ApiProperty({ format: 'uuid' })
  mediaId!: string;

  @ApiProperty()
  url!: string;

  @ApiProperty()
  sortOrder!: number;
}

export class PgDetailResponseDto {
  @ApiProperty({ format: 'uuid' })
  pgId!: string;

  @ApiProperty()
  pgName!: string;

  @ApiPropertyOptional({ nullable: true })
  pgDescription?: string | null;

  @ApiProperty()
  address!: string;

  @ApiProperty()
  cityId!: number;

  @ApiProperty()
  cityName!: string;

  @ApiPropertyOptional({ nullable: true })
  latitude?: number | null;

  @ApiPropertyOptional({ nullable: true })
  longitude?: number | null;

  @ApiProperty()
  contactName!: string;

  @ApiProperty()
  contactPhone!: string;

  @ApiProperty({ type: [PgImageResponseDto] })
  images!: PgImageResponseDto[];

  @ApiProperty({ type: [PgAmenityItemDto] })
  amenities!: PgAmenityItemDto[];

  @ApiProperty({ type: [PgRoomResponseDto] })
  rooms!: PgRoomResponseDto[];

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}
