import { Injectable, Logger } from '@nestjs/common';
import { getEnv } from '../../common/config/env.schema';
import { parseTestNumbers } from '../../common/config/test-numbers';

/**
 * Numbers listed in OTP_TEST_NUMBERS get a fixed login code and no message.
 * Used while WhatsApp/SMS delivery is not set up yet, and for store review
 * accounts. The codes are never logged.
 */
@Injectable()
export class TestNumbersService {
  private readonly logger = new Logger(TestNumbersService.name);
  private readonly codes: Map<string, string>;

  constructor() {
    const raw = getEnv().OTP_TEST_NUMBERS;
    this.codes = raw ? parseTestNumbers(raw) : new Map();
    if (this.codes.size > 0) {
      this.logger.warn(
        `OTP_TEST_NUMBERS is set: ${this.codes.size} number(s) log in with a fixed code and receive no message`,
      );
    }
  }

  /** The fixed code for this E.164 number, or undefined for real numbers. */
  fixedCodeFor(phoneE164: string): string | undefined {
    return this.codes.get(phoneE164);
  }
}
