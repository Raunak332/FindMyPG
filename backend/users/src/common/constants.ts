export const INTERNAL_SERVICE_KEY_HEADER = 'x-internal-service-key';
export const USER_ID_HEADER = 'x-user-id';
export const USER_ROLE_HEADER = 'x-user-role';
export const REQUEST_ID_HEADER = 'x-request-id';

export const USER_ROLE = {
  ADMIN: 'ADMIN',
  CUSTOMER: 'CUSTOMER',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export const ADMIN_USER_LIST_SIZE = {
  min: 1,
  max: 100,
  default: 20,
} as const;

export const FULL_NAME_PATTERN = /^[a-zA-Z0-9 ]+$/;
