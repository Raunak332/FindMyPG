export { formatCurrency, formatPhoneE164 } from './format';
import { formatCurrency } from './format';

export function formatPhoneDisplay(e164: string): string {
  const digits = e164.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return e164;
}

export function maskPhone(phone: string): string {
  if (phone.length < 4) return phone;
  return `******${phone.slice(-4)}`;
}

export function formatRent(amount: number): string {
  return `${formatCurrency(amount)}/mo`;
}

export function formatRoomType(type: string): string {
  const map: Record<string, string> = {
    SINGLE: 'Single',
    DOUBLE: 'Double',
    TRIPLE: 'Triple',
  };
  return map[type] ?? type;
}

const ROOM_TYPE_DETAILS: Record<string, { label: string; short: string; occupancy: number }> = {
  SINGLE: { label: 'Single room', short: 'Single', occupancy: 1 },
  DOUBLE: { label: 'Double sharing', short: 'Double', occupancy: 2 },
  TRIPLE: { label: 'Triple sharing', short: 'Triple', occupancy: 3 },
};

/** Room type with the "sharing" wording used by PGs in India. */
export function roomTypeDetails(type: string) {
  return ROOM_TYPE_DETAILS[type] ?? { label: formatRoomType(type), short: formatRoomType(type), occupancy: 1 };
}

export function generateIdempotencyKey(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(payload);
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
