import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ nullable: true })
  age!: number | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  profilePhotoMediaId?: string | null;

  @ApiPropertyOptional()
  profilePhotoUrl?: string;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class AdminUserListItemDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ nullable: true })
  age!: number | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  profilePhotoMediaId?: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}
