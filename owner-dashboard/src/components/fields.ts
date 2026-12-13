/** Human labels for fields that show up in change requests and history. */
export const FIELD_LABEL: Record<string, string> = {
  pgName: 'Name',
  pgDescription: 'Description',
  address: 'Address',
  cityId: 'City',
  latitude: 'Latitude',
  longitude: 'Longitude',
  contactName: 'Contact name',
  contactPhone: 'Contact phone',
  images: 'Photos',
  amenities: 'Amenities',
  isPaused: 'Paused',
  monthlyRent: 'Rent',
  deposit: 'Deposit',
  totalRooms: 'Total rooms',
  availableRooms: 'Available rooms',
};

export const ACTION_LABEL: Record<string, string> = {
  ROOMS_UPDATED: 'Rooms & pricing updated',
  AMENITIES_UPDATED: 'Amenities updated',
  LISTING_PAUSED: 'Listing paused',
  LISTING_UNPAUSED: 'Listing made live',
  DETAILS_CHANGE_REQUESTED: 'Details change requested',
  DETAILS_CHANGE_APPROVED: 'Details change approved',
  DETAILS_CHANGE_REJECTED: 'Details change rejected',
  PG_CREATED_FROM_REQUEST: 'PG created from owner request',
  OWNER_ASSIGNED: 'Owner assigned',
  OWNER_UNASSIGNED: 'Owner removed',
};

const ROOM_PREFIX: Record<string, string> = { SINGLE: 'Single', DOUBLE: 'Double', TRIPLE: 'Triple' };

export function fieldLabel(field: string): string {
  const [head, tail] = field.split('.');
  if (tail && head && ROOM_PREFIX[head]) return `${ROOM_PREFIX[head]} · ${FIELD_LABEL[tail] ?? tail}`;
  if (!tail && head && ROOM_PREFIX[head]) return `${ROOM_PREFIX[head]} room type`;
  return FIELD_LABEL[field] ?? field;
}

export function formatValue(field: string, value: unknown, cityName?: (id: number) => string | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'cityId' && typeof value === 'number') return cityName?.(value) ?? `City #${value}`;
  if (/(monthlyRent|deposit)$/.test(field) && typeof value === 'number') return `₹${value.toLocaleString('en-IN')}`;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'None';
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if ('add' in v || 'remove' in v) {
      const add = (v.add as string[] | undefined)?.length ?? 0;
      const remove = (v.remove as string[] | undefined)?.length ?? 0;
      return [add ? `${add} added` : '', remove ? `${remove} removed` : ''].filter(Boolean).join(', ') || 'No change';
    }
    return Object.entries(v)
      .map(([k, x]) => `${FIELD_LABEL[k] ?? k}: ${formatValue(k, x)}`)
      .join(' · ');
  }
  return String(value);
}
