import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getEnv } from '../common/config/env.schema';
import {
  ACCESS_TOKEN_TTL_SEC,
  JWT_AUD,
  JWT_ISS,
  UserRole,
} from '../common/constants';

export interface AccessTokenPayload {
  sub: string;
  userId: string;
  role: UserRole;
  iss: string;
  aud: string;
  jti: string;
}

export interface VerifiedAccessToken {
  userId: string;
  role: UserRole;
  jti: string;
  exp: number;
}

@Injectable()
export class AuthJwtService {
  constructor(private readonly jwtService: JwtService) {}

  signAccessToken(userId: string, role: UserRole): { accessToken: string; jti: string; expiresIn: number } {
    const jti = randomBytes(16).toString('hex');
    const payload: AccessTokenPayload = {
      sub: userId,
      userId,
      role,
      iss: JWT_ISS,
      aud: JWT_AUD,
      jti,
    };
    const accessToken = this.jwtService.sign(payload, {
      secret: getEnv().JWT_SECRET,
      expiresIn: ACCESS_TOKEN_TTL_SEC,
    });
    return { accessToken, jti, expiresIn: ACCESS_TOKEN_TTL_SEC };
  }

  verifyAccessToken(token: string): VerifiedAccessToken {
    const payload = this.jwtService.verify<AccessTokenPayload>(token, {
      secret: getEnv().JWT_SECRET,
      issuer: JWT_ISS,
      audience: JWT_AUD,
    });
    return {
      userId: payload.userId,
      role: payload.role,
      jti: payload.jti,
      exp: (payload as AccessTokenPayload & { exp: number }).exp,
    };
  }

  generateRefreshToken(): string {
    return randomBytes(32).toString('base64url');
  }

  hashRefreshToken(refreshToken: string): string {
    return createHash('sha256').update(refreshToken).digest('hex');
  }

  hashOtp(otp: string): string {
    return createHmac('sha256', getEnv().OTP_HMAC_SECRET).update(otp).digest('hex');
  }

  verifyOtp(otp: string, storedHash: string): boolean {
    const computed = this.hashOtp(otp);
    if (computed.length !== storedHash.length) {
      return false;
    }
    return timingSafeEqual(
      Buffer.from(computed, 'hex'),
      Buffer.from(storedHash, 'hex'),
    );
  }

  generateOtp(): string {
    return String(randomInt(100000, 1000000));
  }
}
