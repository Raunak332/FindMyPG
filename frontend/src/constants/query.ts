export const QUERY_KEYS = {
  cities: ['cities'] as const,
  amenities: ['amenities'] as const,
  usersMe: ['users', 'me'] as const,
  pgsList: (page: number, sort: string) => ['pgs', 'list', page, sort] as const,
  pgsSearch: (filters: string, page: number, sort: string) =>
    ['pgs', 'search', filters, page, sort] as const,
  pgDetail: (pgId: string) => ['pg', 'detail', pgId] as const,
  sessions: ['auth', 'sessions'] as const,
} as const;

export const STALE_TIMES = {
  cities: 24 * 60 * 60 * 1000,
  amenities: 24 * 60 * 60 * 1000,
  pgsList: 2 * 60 * 1000,
  pgsSearch: 2 * 60 * 1000,
  pgDetail: 5 * 60 * 1000,
  usersMe: 5 * 60 * 1000,
} as const;

export const PG_SORT_OPTIONS = [
  { label: 'Newest', value: 'createdAt,desc' },
  { label: 'Price: low to high', value: 'startingRent,asc' },
  { label: 'Price: high to low', value: 'startingRent,desc' },
  { label: 'Oldest', value: 'createdAt,asc' },
] as const;

export const DEFAULT_PG_SORT = 'createdAt,desc';
export const PG_PAGE_SIZE = 20;
