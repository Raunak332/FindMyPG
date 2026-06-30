import { ApiProperty } from '@nestjs/swagger';

export class UploadResponseDto {
  @ApiProperty({ format: 'uuid' })
  mediaId!: string;

  @ApiProperty({ example: 'PROFILE_PHOTO' })
  mediaType!: string;

  @ApiProperty({ example: 'https://cdn.example.com/media/abc.jpg' })
  url!: string;
}

export class MediaItemResponseDto {
  @ApiProperty({ format: 'uuid' })
  mediaId!: string;

  @ApiProperty({ example: 'PROFILE_PHOTO' })
  mediaType!: string;

  @ApiProperty()
  url!: string;

  @ApiProperty({ example: 'image/jpeg' })
  mimeType!: string;

  @ApiProperty({ example: 102400 })
  fileSize!: number;

  @ApiProperty({ format: 'uuid' })
  uploadedBy!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}
