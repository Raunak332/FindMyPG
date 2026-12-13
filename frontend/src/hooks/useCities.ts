import { useQuery } from '@tanstack/react-query';
import { pgApi } from '@/api/pg.api';
import { QUERY_KEYS, STALE_TIMES } from '@/constants/query';

export function useCities() {
  return useQuery({
    queryKey: QUERY_KEYS.cities,
    queryFn: async () => (await pgApi.listCities()).data.content,
    staleTime: STALE_TIMES.cities,
  });
}

export function useAmenities() {
  return useQuery({
    queryKey: QUERY_KEYS.amenities,
    queryFn: async () => (await pgApi.listAmenities()).data.content,
    staleTime: STALE_TIMES.amenities,
  });
}

/** "Bangalore" is stored in the API; show the name people in the city use. */
export function displayCityName(name: string): string {
  return name === 'Bangalore' ? 'Bengaluru' : name;
}
