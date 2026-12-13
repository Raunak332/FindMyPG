import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MockCaptchaProvider } from '../auth/captcha/mock.provider';
import { TurnstileCaptchaProvider } from '../auth/captcha/turnstile.provider';
import { MockSmsProvider } from '../auth/sms/mock.provider';
import {
  GupshupSmsProvider,
  Msg91SmsProvider,
  TwilioSmsProvider,
} from '../auth/sms/stub.providers';
import { AdminOwnersService } from './admin-owners.service';
import { OwnerAuthService } from './owner-auth.service';
import { AdminOwnersController, OwnerAuthController } from './owners.controller';

@Module({
  imports: [HttpModule, AuthModule],
  controllers: [OwnerAuthController, AdminOwnersController],
  providers: [
    OwnerAuthService,
    AdminOwnersService,
    MockCaptchaProvider,
    TurnstileCaptchaProvider,
    MockSmsProvider,
    GupshupSmsProvider,
    Msg91SmsProvider,
    TwilioSmsProvider,
  ],
})
export class OwnersModule {}
