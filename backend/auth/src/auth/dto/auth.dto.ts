import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import { OTP_INTENT, OtpIntent } from '../../common/constants';

export class OtpSendDto {
  @ApiProperty({ example: '9876543210', pattern: '^[6-9]\\d{9}$' })
  @Matches(/^[6-9]\d{9}$/)
  phoneNumber!: string;

  @ApiProperty({ enum: OTP_INTENT, example: OTP_INTENT.SIGNUP })
  @IsEnum(OTP_INTENT)
  intent!: OtpIntent;

  @ApiPropertyOptional({ description: 'Cloudflare Turnstile token (required in prod)' })
  @IsOptional()
  @IsString()
  captchaToken?: string;
}

export class OtpVerifyDto {
  @ApiProperty({ example: '9876543210', pattern: '^[6-9]\\d{9}$' })
  @Matches(/^[6-9]\d{9}$/)
  phoneNumber!: string;

  @ApiProperty({ example: '123456', minLength: 6, maxLength: 6 })
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  otp!: string;

  @ApiProperty({ enum: OTP_INTENT, example: OTP_INTENT.SIGNUP })
  @IsEnum(OTP_INTENT)
  intent!: OtpIntent;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  refreshToken!: string;
}

export class LogoutDto {
  @ApiProperty({ example: '9876543210', pattern: '^[6-9]\\d{9}$' })
  @Matches(/^[6-9]\d{9}$/)
  phoneNumber!: string;
}
