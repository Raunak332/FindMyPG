import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MockCaptchaProvider } from '../auth/captcha/mock.provider';
import { TurnstileCaptchaProvider } from '../auth/captcha/turnstile.provider';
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
  ],
})
export class OwnersModule {}
