import { Injectable, Logger } from '@nestjs/common';
import { CAPTCHA_MOCK_TOKEN } from '../../common/constants';
import type {
  CaptchaProvider,
  CaptchaVerifyResult,
} from './captcha-provider.interface';

@Injectable()
export class MockCaptchaProvider implements CaptchaProvider {
  private readonly logger = new Logger(MockCaptchaProvider.name);

  async verify(token: string): Promise<CaptchaVerifyResult> {
    const success = token === CAPTCHA_MOCK_TOKEN;
    if (!success) {
      this.logger.debug('Mock CAPTCHA rejected token');
    }
    return { success };
  }
}
