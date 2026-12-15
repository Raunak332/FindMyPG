export const INTERNAL_SERVICE_KEY_HEADER = 'x-internal-service-key';
export const USER_ID_HEADER = 'x-user-id';
export const USER_ROLE_HEADER = 'x-user-role';
export const REQUEST_ID_HEADER = 'x-request-id';
export const IDEMPOTENCY_KEY_HEADER = 'x-idempotency-key';

export const USER_ROLE = {
  ADMIN: 'ADMIN',
  CUSTOMER: 'CUSTOMER',
  /** PG owner signed in to the owner dashboard; X-User-Id is the ownerId. */
  OWNER: 'OWNER',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export const PG_LIST_SIZE = {
  min: 1,
  max: 20,
  default: 20,
} as const;

export const MAX_PG_IMAGES = 20;
export const MAX_PG_AMENITIES = 10;
export const IDEMPOTENCY_KEY_MAX_LENGTH = 128;

export const ROOM_TYPE = {
  SINGLE: 'SINGLE',
  DOUBLE: 'DOUBLE',
  TRIPLE: 'TRIPLE',
} as const;

export type RoomTypeValue = (typeof ROOM_TYPE)[keyof typeof ROOM_TYPE];

export const AVAILABILITY_FILTER = {
  AVAILABLE: 'AVAILABLE',
  FULL: 'FULL',
} as const;

export type AvailabilityFilterValue =
  (typeof AVAILABILITY_FILTER)[keyof typeof AVAILABILITY_FILTER];

export const INDIAN_PHONE_E164 = /^\+91[6-9]\d{9}$/;
export const INDIAN_PHONE_LOCAL = /^[6-9]\d{9}$/;

/** Upper bounds for listing numbers (DB columns are Decimal(10,2) and Int). */
export const MAX_MONTHLY_RENT = 1_000_000;
export const MAX_DEPOSIT = 10_000_000;
export const MAX_ROOMS_PER_TYPE = 10_000;
export const MAX_PG_DESCRIPTION_LENGTH = 5000;
