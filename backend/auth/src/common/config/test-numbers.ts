import { INDIAN_PHONE_LOCAL } from '../constants';

const CODE = /^\d{6}$/;
const MAX_TEST_NUMBERS = 10;

/**
 * Parses OTP_TEST_NUMBERS (`9876543210:482913,9123456780:105522`) into a map
 * of E.164 number -> fixed 6-digit code. Throws on any malformed entry so a
 * typo stops the service at boot instead of silently locking someone out.
 */
export function parseTestNumbers(raw: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of raw.split(',').map((e) => e.trim()).filter(Boolean)) {
    const [phone, code, extra] = entry.split(':').map((p) => p.trim());
    if (extra !== undefined || !phone || !code) {
      throw new Error(`OTP_TEST_NUMBERS entry "${entry}" must look like 9876543210:123456`);
    }
    if (!INDIAN_PHONE_LOCAL.test(phone)) {
      throw new Error(`OTP_TEST_NUMBERS: "${phone}" is not a 10-digit Indian mobile number`);
    }
    if (!CODE.test(code) || /^(\d)\1{5}$/.test(code) || code === '123456') {
      throw new Error(`OTP_TEST_NUMBERS: the code for ${phone} must be 6 random digits`);
    }
    map.set(`+91${phone}`, code);
  }
  if (map.size > MAX_TEST_NUMBERS) {
    throw new Error(`OTP_TEST_NUMBERS allows at most ${MAX_TEST_NUMBERS} numbers`);
  }
  return map;
}
