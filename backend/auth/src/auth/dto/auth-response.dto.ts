import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OtpSendResponseDto {
  @ApiProperty({ example: 'OTP sent successfully' })
  message!: string;

  @ApiProperty({ example: 300 })
  expiresInSeconds!: number;
}

export class AuthTokensResponseDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ format: 'uuid' })
  sessionId!: string;

  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: 900 })
  expiresIn!: number;

  @ApiProperty({ enum: ['ADMIN', 'CUSTOMER'] })
  role!: string;
}

export class OtpVerifySignupResponseDto extends AuthTokensResponseDto {
  @ApiProperty({ example: false })
  profileComplete!: boolean;
}

export class RefreshResponseDto {
  @ApiProperty({ format: 'uuid' })
  sessionId!: string;

  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: 900 })
  expiresIn!: number;
}

export class SessionItemDto {
  @ApiProperty({ format: 'uuid' })
  sessionId!: string;

  @ApiPropertyOptional({ nullable: true })
  deviceLabel!: string | null;

  @ApiPropertyOptional({ nullable: true })
  userAgent!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  lastUsedAt!: string | null;

  @ApiProperty({ format: 'date-time' })
  expiresAt!: string;

  @ApiProperty()
  current!: boolean;
}

export class SessionListResponseDto {
  @ApiProperty({ type: [SessionItemDto] })
  sessions!: SessionItemDto[];
}
