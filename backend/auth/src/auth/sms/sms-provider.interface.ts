/** Delivers a login OTP to a phone number (SMS, WhatsApp, ...). */
export interface SmsProvider {
  /** phoneNumber is E.164, e.g. +919876543210. */
  sendOtp(phoneNumber: string, otp: string): Promise<void>;
}
