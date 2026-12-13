import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class OwnerOtpSendDto {
  @ApiProperty({ example: '9876543210', pattern: '^[6-9]\\d{9}$' })
  @Matches(/^[6-9]\d{9}$/)
  phoneNumber!: string;

  @ApiPropertyOptional({ description: 'Cloudflare Turnstile token (required in prod)' })
  @IsOptional()
  @IsString()
  captchaToken?: string;
}

export class OwnerOtpVerifyDto {
  @ApiProperty({ example: '9876543210', pattern: '^[6-9]\\d{9}$' })
  @Matches(/^[6-9]\d{9}$/)
  phoneNumber!: string;

  @ApiProperty({ example: '123456' })
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  otp!: string;
}

export class OwnerRefreshDto {
  @ApiProperty()
  @IsString()
  refreshToken!: string;
}

export class CreateOwnerDto {
  @ApiProperty({ example: '9876543210', pattern: '^[6-9]\\d{9}$' })
  @Matches(/^[6-9]\d{9}$/, { message: 'Enter a 10-digit Indian mobile number' })
  phoneNumber!: string;

  @ApiPropertyOptional({ maxLength: 100, description: 'Optional label, e.g. the owner name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  displayName?: string;
}

export class UpdateOwnerDto {
  @ApiPropertyOptional({ maxLength: 100, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  displayName?: string;

  @ApiPropertyOptional({ description: 'false revokes dashboard access immediately' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ListOwnersQueryDto {
  @ApiPropertyOptional({ description: 'Digits of the mobile number, or part of the name' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  q?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  size?: number;
}
