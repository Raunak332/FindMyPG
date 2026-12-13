export type RoomType = 'SINGLE' | 'DOUBLE' | 'TRIPLE';
export const ROOM_TYPES: RoomType[] = ['SINGLE', 'DOUBLE', 'TRIPLE'];
export const ROOM_LABEL: Record<RoomType, string> = {
  SINGLE: 'Single sharing',
  DOUBLE: 'Double sharing',
  TRIPLE: 'Triple sharing',
};

export interface Room {
  roomId: string;
  roomType: RoomType;
  totalRooms: number;
  availableRooms: number;
  monthlyRent: number;
  deposit: number | null;
}

export interface PgSummary {
  pgId: string;
  pgName: string;
  address: string;
  cityId: number;
  cityName: string;
  isPaused: boolean;
  thumbnailUrl: string | null;
  startingRent: number | null;
  totalRooms: number;
  availableRooms: number;
  rooms: Room[];
  ownerCount: number;
  pendingChangeRequests: number;
  updatedAt: string;
}

export type ChangeStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface ChangeRequest {
  id: string;
  pgId: string | null;
  pgName?: string | null;
  ownerId: string;
  type: 'UPDATE_DETAILS' | 'NEW_PG';
  status: ChangeStatus;
  payload: {
    changes?: Record<string, unknown> & { images?: { add?: string[]; remove?: string[] } };
    previous?: Record<string, unknown>;
    pg?: NewPgInput;
    note?: string;
  };
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  mediaUrls?: Record<string, string>;
}

export interface PgDetail {
  pgId: string;
  pgName: string;
  pgDescription: string | null;
  address: string;
  cityId: number;
  cityName: string;
  latitude: number | null;
  longitude: number | null;
  contactName: string;
  contactPhone: string;
  images: { mediaId: string; url: string; sortOrder: number }[];
  amenities: { amenityId: number; name: string }[];
  rooms: Room[];
  isPaused: boolean;
  createdAt: string;
  updatedAt: string;
  pendingChangeRequest: ChangeRequest | null;
}

export interface Reference {
  cities: { cityId: number; name: string }[];
  amenities: { amenityId: number; name: string }[];
}

export interface AuditEntry {
  id: string;
  action: string;
  actorId: string;
  actorRole: string;
  fields: { field: string; old: unknown; new: unknown }[];
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface Owner {
  ownerId: string;
  phoneNumber: string;
  displayName: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface NewPgInput {
  pgName: string;
  pgDescription?: string;
  address: string;
  cityId: number;
  latitude?: number;
  longitude?: number;
  contactName: string;
  contactPhone: string;
  amenityIds: number[];
  rooms: { roomType: RoomType; totalRooms: number; availableRooms: number; monthlyRent: number; deposit?: number }[];
  mediaIds?: string[];
  note?: string;
}

export interface DetailsChangeInput {
  pgName?: string;
  pgDescription?: string;
  address?: string;
  cityId?: number;
  latitude?: number;
  longitude?: number;
  contactName?: string;
  contactPhone?: string;
  images?: { add?: string[]; remove?: string[] };
  note?: string;
}
