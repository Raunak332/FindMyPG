import { apiClient } from './client';
import type {
  Amenity,
  City,
  PaginatedResponse,
  PgDetail,
  PgListItem,
  SearchFilters,
} from '@/types';

export const pgApi = {
  listPgs(params: { page?: number; size?: number; sort?: string }) {
    return apiClient.get<PaginatedResponse<PgListItem>>('/v1/pgs', { params });
  },

  searchPgs(params: SearchFilters & { page?: number; size?: number; sort?: string }) {
    const query: Record<string, string | number | number[]> = {};
    if (params.page !== undefined) query.page = params.page;
    if (params.size !== undefined) query.size = params.size;
    if (params.sort) query.sort = params.sort;
    if (params.cityId !== undefined) query.cityId = params.cityId;
    if (params.roomType) query.roomType = params.roomType;
    if (params.minRent !== undefined) query.minRent = params.minRent;
    if (params.maxRent !== undefined) query.maxRent = params.maxRent;
    if (params.availability) query.availability = params.availability;
    if (params.amenityIds?.length) {
      query.amenityIds = params.amenityIds;
    }
    return apiClient.get<PaginatedResponse<PgListItem>>('/v1/pgs/search', {
      params: query,
      paramsSerializer: {
        indexes: null,
      },
    });
  },

  getPg(pgId: string) {
    return apiClient.get<PgDetail>(`/v1/pgs/${pgId}`);
  },

  listCities() {
    return apiClient.get<{ content: City[] }>('/v1/cities');
  },

  listAmenities() {
    return apiClient.get<{ content: Amenity[] }>('/v1/amenities');
  },
};
