export const INTERNAL_SERVICE_KEY_HEADER = 'x-internal-service-key';
export const USER_ID_HEADER = 'x-user-id';
export const USER_ROLE_HEADER = 'x-user-role';
export const REQUEST_ID_HEADER = 'x-request-id';
export const IDEMPOTENCY_KEY_HEADER = 'x-idempotency-key';
export const AUTHORIZATION_HEADER = 'authorization';

export const USER_ROLE = {
  ADMIN: 'ADMIN',
  CUSTOMER: 'CUSTOMER',
  /** Owner-dashboard identity. Only ever carried by owner-audience tokens. */
  OWNER: 'OWNER',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export const JWT_ISS = 'findmypg-auth';
export const JWT_AUD = 'findmypg-api';
/** Audience of owner-dashboard tokens. Customer/admin tokens never carry it. */
export const JWT_OWNER_AUD = 'findmypg-owner-dashboard';
export const OWNER_OTP_INTENT = 'OWNER_LOGIN';
export const OWNER_REFRESH_TOKEN_TTL_DAYS = 7;
export const ACCESS_TOKEN_TTL_SEC = 900;
export const REFRESH_TOKEN_TTL_DAYS = 30;
export const OTP_TTL_SEC = 300;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_LOCKOUT_SEC = 900;
export const OTP_SEND_LIMIT_PER_PHONE = 3;
export const OTP_SEND_WINDOW_SEC = 900;
export const OTP_SEND_IP_PER_MIN = 10;
export const OTP_SEND_IP_PER_DAY = 30;
/** Each WhatsApp/SMS login message costs money: cap any one number per day. */
export const OTP_SEND_PHONE_PER_DAY = 10;
/** Photo uploads (R2 write operations and storage). */
export const UPLOAD_USER_PER_MIN = 10;
export const UPLOAD_USER_PER_HOUR = 60;
export const UPLOAD_IP_PER_MIN = 20;
/** Redis flags set by deploy/kill-switch.sh; see RedisService.isKillSwitchOn. */
export const KILL_SWITCH = {
  OTP: 'otp',
  UPLOADS: 'uploads',
} as const;
export type KillSwitch = (typeof KILL_SWITCH)[keyof typeof KILL_SWITCH];
export const RATE_LIMIT_IP_PER_MIN = 100;
export const RATE_LIMIT_USER_PER_MIN = 300;
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
/** Same limits as the Media Service: one file plus the mediaType field. */
export const MULTIPART_LIMITS = {
  fileSize: MAX_FILE_SIZE_BYTES,
  files: 1,
  fields: 2,
  parts: 3,
  fieldSize: 1024,
  headerPairs: 50,
} as const;

export const INDIAN_PHONE_LOCAL = /^[6-9]\d{9}$/;
export const INDIAN_PHONE_E164 = /^\+91[6-9]\d{9}$/;

export const OTP_INTENT = {
  SIGNUP: 'SIGNUP',
  LOGIN: 'LOGIN',
} as const;

export type OtpIntent = (typeof OTP_INTENT)[keyof typeof OTP_INTENT];

export const CAPTCHA_MOCK_TOKEN = 'test-pass';
