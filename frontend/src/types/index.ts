export type AuthIntent = 'SIGNUP' | 'LOGIN';
export type UserRole = 'CUSTOMER' | 'ADMIN';
export type RoomType = 'SINGLE' | 'DOUBLE' | 'TRIPLE';
export type AvailabilityFilter = 'AVAILABLE' | 'FULL';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiresIn: number;
}

export interface UserProfile {
  userId: string;
  fullName: string;
  age: number;
  profilePhotoMediaId?: string | null;
  profilePhotoUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface City {
  cityId: number;
  name: string;
  slug: string;
}

export interface Amenity {
  amenityId: number;
  name: string;
  slug: string;
}

export interface PgListItem {
  pgId: string;
  pgName: string;
  cityId: number;
  cityName: string;
  address: string;
  thumbnailUrl?: string | null;
  startingRent: number;
  amenities: string[];
  hasAvailability: boolean;
}

export interface PgRoom {
  roomType: RoomType;
  totalRooms: number;
  availableRooms: number;
  monthlyRent: number;
}

export interface PgImage {
  mediaId: string;
  url: string;
  sortOrder: number;
}

export interface PgDetail extends PgListItem {
  pgDescription?: string | null;
  contactName: string;
  contactPhone: string;
  latitude?: number | null;
  longitude?: number | null;
  images: PgImage[];
  rooms: PgRoom[];
}

export interface PaginatedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface Session {
  sessionId: string;
  deviceLabel?: string | null;
  createdAt: string;
  lastActiveAt: string;
  current: boolean;
}

export interface ApiErrorDetail {
  field?: string;
  message?: string;
  remainingAttempts?: number;
}

export interface ApiErrorBody {
  timestamp: string;
  status: number;
  error: string;
  code: string;
  message: string;
  path: string;
  requestId?: string;
  details?: ApiErrorDetail[];
}

export interface SearchFilters {
  cityId?: number;
  roomType?: RoomType;
  minRent?: number;
  maxRent?: number;
  amenityIds?: number[];
  availability?: AvailabilityFilter;
}

export interface PendingDeepLink {
  route: string;
  params: Record<string, string>;
  capturedAt: string;
}
