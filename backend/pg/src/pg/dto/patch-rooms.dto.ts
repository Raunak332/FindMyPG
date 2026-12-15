import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_ROOMS_PER_TYPE,
  ROOM_TYPE,
  type RoomTypeValue,
} from '../../common/constants';

export class PatchPgRoomDto {
  @ApiProperty({ enum: ['SINGLE', 'DOUBLE', 'TRIPLE'] })
  @IsEnum(ROOM_TYPE)
  roomType!: RoomTypeValue;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS_PER_TYPE)
  availableRooms!: number;
}

export class PatchPgRoomsDto {
  @ApiProperty({ type: [PatchPgRoomDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PatchPgRoomDto)
  rooms!: PatchPgRoomDto[];
}
