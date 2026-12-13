import type { IconName } from '@/components/ui/Icon';
import type { PgAmenityItem } from '@/types';

/** Amenity display name; tolerates plain strings from older API responses. */
export function amenityName(a: PgAmenityItem | string): string {
  return typeof a === 'string' ? a : a.name;
}

export function amenityKey(a: PgAmenityItem | string): string {
  return typeof a === 'string' ? a : String(a.amenityId);
}

/** Maps amenity names/slugs from the API to icons. Unknown amenities fall back to a check. */
const AMENITY_ICONS: Record<string, IconName> = {
  wifi: 'wifi',
  ac: 'wind',
  laundry: 'refresh-cw',
  'food-included': 'coffee',
  food: 'coffee',
  'power-backup': 'battery-charging',
  parking: 'truck',
  cctv: 'video',
  gym: 'activity',
  housekeeping: 'feather',
  'ro-water': 'droplet',
  water: 'droplet',
  tv: 'tv',
  security: 'shield',
  geyser: 'thermometer',
};

function slugify(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function amenityIcon(nameOrSlug: string): IconName {
  return AMENITY_ICONS[slugify(nameOrSlug)] ?? AMENITY_ICONS[nameOrSlug] ?? 'check';
}

/** Short labels for dense contexts like listing cards. */
export function amenityShortLabel(name: string): string {
  const map: Record<string, string> = {
    'food-included': 'Meals',
    'power-backup': 'Power backup',
    'ro-water': 'RO water',
  };
  return map[slugify(name)] ?? name;
}
