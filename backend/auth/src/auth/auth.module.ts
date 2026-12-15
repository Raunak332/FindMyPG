import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { getEnv } from '../common/config/env.schema';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthJwtService } from './jwt.service';
import { RefreshSessionService } from './refresh-session.service';
import { MockCaptchaProvider } from './captcha/mock.provider';
import { TurnstileCaptchaProvider } from './captcha/turnstile.provider';
import { MockSmsProvider } from './sms/mock.provider';
import { NoneSmsProvider } from './sms/none.provider';
import { TestNumbersService } from './sms/test-numbers.service';
import {
  GupshupSmsProvider,
  Msg91SmsProvider,
  TwilioSmsProvider,
} from './sms/stub.providers';
import { WhatsAppCloudOtpProvider } from './sms/whatsapp-cloud.provider';
import { OtpSenderService } from './sms/otp-sender.service';

@Module({
  imports: [
    HttpModule,
    JwtModule.register({
      secret: getEnv().JWT_SECRET,
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthJwtService,
    RefreshSessionService,
    MockCaptchaProvider,
    TurnstileCaptchaProvider,
    MockSmsProvider,
    NoneSmsProvider,
    TestNumbersService,
    GupshupSmsProvider,
    Msg91SmsProvider,
    TwilioSmsProvider,
    WhatsAppCloudOtpProvider,
    OtpSenderService,
  ],
  exports: [AuthService, AuthJwtService, OtpSenderService],
})
export class AuthModule {}
