import type { MediaClient } from '../media/media.client';

/**
 * Photos an owner attaches to a change request are not on any listing until
 * the admin approves, so the Media Service would see them as unused uploads
 * and delete them after 24 hours. While a request is pending we "hold" each
 * new photo with one extra link, and drop that link when the request is
 * approved (the listing then holds its own link), rejected or cancelled.
 *
 * Requests created before holds existed carry no `photosHeld` marker and are
 * never released, so a live photo can't lose its only link.
 */
export const PHOTOS_HELD_KEY = 'photosHeld';

export function heldPhotoIds(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const p = payload as {
    photosHeld?: boolean;
    changes?: { images?: { add?: string[] } };
    pg?: { mediaIds?: string[] };
  };
  if (p.photosHeld !== true) return [];
  return [...(p.changes?.images?.add ?? []), ...(p.pg?.mediaIds ?? [])];
}

/** Links every photo; on failure undoes the links already made and rethrows. */
export async function holdPhotos(
  media: MediaClient,
  mediaIds: string[],
  requestId?: string,
): Promise<void> {
  const done: string[] = [];
  try {
    for (const id of mediaIds) {
      await media.link(id, requestId);
      done.push(id);
    }
  } catch (error) {
    await releasePhotos(media, done, requestId);
    throw error;
  }
}

/** Best effort: MediaClient.unlink logs and swallows failures. */
export async function releasePhotos(
  media: MediaClient,
  mediaIds: string[],
  requestId?: string,
): Promise<void> {
  for (const id of mediaIds) {
    await media.unlink(id, requestId);
  }
}

/** Hides the internal marker from API responses. */
export function withoutHoldMarker(payload: unknown): unknown {
  if (
    !payload ||
    typeof payload !== 'object' ||
    !(PHOTOS_HELD_KEY in payload)
  ) {
    return payload;
  }
  const { [PHOTOS_HELD_KEY]: _held, ...rest } = payload as Record<
    string,
    unknown
  >;
  return rest;
}
