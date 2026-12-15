export const INTERNAL_SERVICE_KEY_HEADER = 'x-internal-service-key';
export const USER_ID_HEADER = 'x-user-id';
export const USER_ROLE_HEADER = 'x-user-role';
export const REQUEST_ID_HEADER = 'x-request-id';
export const IDEMPOTENCY_KEY_HEADER = 'x-idempotency-key';

export const USER_ROLE = {
  ADMIN: 'ADMIN',
  CUSTOMER: 'CUSTOMER',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export const MEDIA_TYPE = {
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO',
  DOCUMENT: 'DOCUMENT',
} as const;

export type MediaTypeValue = (typeof MEDIA_TYPE)[keyof typeof MEDIA_TYPE];

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_BATCH_IDS = 20;
/**
 * Multipart limits: one file plus the mediaType field. Anything more is
 * refused before it is read, so a request cannot smuggle extra files.
 */
export const MULTIPART_LIMITS = {
  fileSize: MAX_FILE_SIZE_BYTES,
  files: 1,
  fields: 2,
  parts: 3,
  fieldSize: 1024,
  headerPairs: 50,
} as const;
/** Objects are never overwritten (new key per upload), so caches may keep them. */
export const MEDIA_CACHE_CONTROL = 'public, max-age=31536000, immutable';
export const IDEMPOTENCY_KEY_MAX_LENGTH = 128;

export const MIME_BY_MEDIA_TYPE: Record<MediaTypeValue, readonly string[]> = {
  IMAGE: ['image/jpeg', 'image/png', 'image/webp'],
  VIDEO: ['video/mp4', 'video/webm'],
  DOCUMENT: ['application/pdf'],
};

export const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
};

export const S3_PREFIX_BY_MEDIA_TYPE: Record<MediaTypeValue, string> = {
  IMAGE: 'images',
  VIDEO: 'videos',
  DOCUMENT: 'documents',
};
