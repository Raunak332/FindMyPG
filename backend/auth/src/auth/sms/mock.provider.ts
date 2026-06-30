import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MockSmsProvider {
  private readonly logger = new Logger(MockSmsProvider.name);

  async sendOtp(phoneNumber: string, otp: string): Promise<void> {
    this.logger.log(`[MOCK SMS] OTP for ${phoneNumber}: ${otp}`);
  }
}
