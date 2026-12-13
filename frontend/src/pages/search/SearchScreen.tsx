import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
// Native sheet (SwiftUI / Jetpack Compose) with a @gorhom/bottom-sheet-compatible API.
import {
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetMethods,
} from '@expo/ui/community/bottom-sheet';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { pgApi } from '@/api/pg.api';
import { PGCard } from '@/components/pg/PGCard';
import { FilterChip } from '@/components/ui/FilterChip';
import { PGCardSkeleton, EmptyState } from '@/components/ui/EmptyState';
import { ScreenHeader } from '@/components/layout/ScreenContainer';
import { DEFAULT_PG_SORT, PG_PAGE_SIZE, QUERY_KEYS, STALE_TIMES } from '@/constants/query';
import { colors, spacing } from '@/styles/theme';
import type { SearchStackParamList } from '@/navigation/types';
import type { PgListItem, RoomType, SearchFilters } from '@/types';

type Props = NativeStackScreenProps<SearchStackParamList, 'SearchHome'>;

export function SearchScreen({ navigation, route }: Props) {
  const initialCityId = route.params?.cityId;
  const sheetRef = useRef<BottomSheetMethods>(null);
  const [draft, setDraft] = useState<SearchFilters>({ cityId: initialCityId });
  const [applied, setApplied] = useState<SearchFilters>({ cityId: initialCityId });
  const [sort] = useState(DEFAULT_PG_SORT);

  const { data: cities } = useQuery({
    queryKey: QUERY_KEYS.cities,
    queryFn: async () => (await pgApi.listCities()).data.content,
    staleTime: STALE_TIMES.cities,
  });

  const { data: amenities } = useQuery({
    queryKey: QUERY_KEYS.amenities,
    queryFn: async () => (await pgApi.listAmenities()).data.content,
    staleTime: STALE_TIMES.amenities,
  });

  const filterKey = JSON.stringify(applied);

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, refetch, isRefetching, error } =
    useInfiniteQuery({
      queryKey: QUERY_KEYS.pgsSearch(filterKey, 0, sort),
      queryFn: async ({ pageParam = 0 }) => {
        const { data: res } = await pgApi.searchPgs({ ...applied, page: pageParam, size: PG_PAGE_SIZE, sort });
        return res;
      },
      initialPageParam: 0,
      getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
      staleTime: STALE_TIMES.pgsSearch,
    });

  const listings = data?.pages.flatMap((p) => p.content) ?? [];

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onClear: () => void }[] = [];
    if (applied.cityId && cities) {
      const city = cities.find((c) => c.cityId === applied.cityId);
      if (city) {
        chips.push({
          key: `city-${city.cityId}`,
          label: city.name,
          onClear: () => setApplied((f) => ({ ...f, cityId: undefined })),
        });
      }
    }
    if (applied.roomType) {
      chips.push({
        key: 'roomType',
        label: applied.roomType,
        onClear: () => setApplied((f) => ({ ...f, roomType: undefined })),
      });
    }
    if (applied.availability) {
      chips.push({
        key: 'availability',
        label: applied.availability,
        onClear: () => setApplied((f) => ({ ...f, availability: undefined })),
      });
    }
    applied.amenityIds?.forEach((id) => {
      const a = amenities?.find((x) => x.amenityId === id);
      if (a) {
        chips.push({
          key: `amenity-${id}`,
          label: a.name,
          onClear: () =>
            setApplied((f) => ({
              ...f,
              amenityIds: f.amenityIds?.filter((x) => x !== id),
            })),
        });
      }
    });
    return chips;
  }, [applied, cities, amenities]);

  const renderItem = useCallback(
    ({ item }: { item: PgListItem }) => (
      <PGCard listing={item} onPress={() => navigation.navigate('PgDetail', { pgId: item.pgId })} />
    ),
    [navigation],
  );

  const toggleAmenity = (id: number) => {
    setDraft((f) => {
      const current = f.amenityIds ?? [];
      if (current.includes(id)) return { ...f, amenityIds: current.filter((x) => x !== id) };
      if (current.length >= 10) return f;
      return { ...f, amenityIds: [...current, id] };
    });
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Search"
        right={
          <Pressable style={styles.filterBtn} onPress={() => sheetRef.current?.present()}>
            <Text style={styles.filterBtnText}>Filters</Text>
          </Pressable>
        }
      />
      {activeChips.length > 0 && (
        <ScrollView horizontal style={styles.chips} contentContainerStyle={styles.chipsContent}>
          {activeChips.map((c) => (
            <FilterChip key={c.key} label={c.label} onRemove={c.onClear} />
          ))}
        </ScrollView>
      )}
      {isLoading ? (
        <View style={styles.list}><PGCardSkeleton /><PGCardSkeleton /></View>
      ) : error ? (
        <EmptyState title="Search failed" message="Try adjusting filters." />
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.pgId}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListHeaderComponent={<Text style={styles.count}>{data?.pages[0]?.totalElements ?? 0} properties found</Text>}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
          onEndReached={() => hasNextPage && fetchNextPage()}
          ListEmptyComponent={<EmptyState title="No PGs match your filters" message="Try adjusting your filters." />}
          ListFooterComponent={isFetchingNextPage ? <ActivityIndicator color={colors.primary} /> : undefined}
        />
      )}

      <BottomSheetModal
        ref={sheetRef}
        snapPoints={['75%']}
        enablePanDownToClose
      >
        <BottomSheetScrollView style={styles.sheet}>
          <Text style={styles.sheetTitle}>Filters</Text>
          <Text style={styles.sectionLabel}>City</Text>
          <View style={styles.options}>
            {cities?.map((c) => (
              <Pressable
                key={c.cityId}
                style={[styles.option, draft.cityId === c.cityId && styles.optionActive]}
                onPress={() => setDraft((f) => ({ ...f, cityId: f.cityId === c.cityId ? undefined : c.cityId }))}
              >
                <Text style={[styles.optionText, draft.cityId === c.cityId && styles.optionTextActive]}>{c.name}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.sectionLabel}>Room Type</Text>
          <View style={styles.options}>
            {(['SINGLE', 'DOUBLE', 'TRIPLE'] as RoomType[]).map((rt) => (
              <Pressable
                key={rt}
                style={[styles.option, draft.roomType === rt && styles.optionActive]}
                onPress={() => setDraft((f) => ({ ...f, roomType: f.roomType === rt ? undefined : rt }))}
              >
                <Text style={[styles.optionText, draft.roomType === rt && styles.optionTextActive]}>{rt}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.sectionLabel}>Amenities (AND)</Text>
          <View style={styles.options}>
            {amenities?.map((a) => (
              <Pressable
                key={a.amenityId}
                style={[styles.option, draft.amenityIds?.includes(a.amenityId) && styles.optionActive]}
                onPress={() => toggleAmenity(a.amenityId)}
              >
                <Text style={[styles.optionText, draft.amenityIds?.includes(a.amenityId) && styles.optionTextActive]}>{a.name}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            style={styles.applyBtn}
            onPress={() => {
              setApplied(draft);
              sheetRef.current?.dismiss();
            }}
          >
            <Text style={styles.applyBtnText}>Apply Filters</Text>
          </Pressable>
        </BottomSheetScrollView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  filterBtn: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  filterBtnText: { color: colors.white, fontWeight: '600' },
  chips: { maxHeight: 44 },
  chipsContent: { paddingHorizontal: spacing.md, gap: 8 },
  list: { padding: spacing.md },
  count: { fontSize: 14, color: colors.textSecondary, marginBottom: spacing.sm },
  sheet: { padding: spacing.md },
  sheetTitle: { fontSize: 20, fontWeight: '600', marginBottom: spacing.md },
  sectionLabel: { fontSize: 14, fontWeight: '500', marginTop: spacing.md, marginBottom: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  optionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionText: { fontSize: 14, color: colors.text },
  optionTextActive: { color: colors.white },
  applyBtn: { backgroundColor: colors.primary, padding: 16, borderRadius: 10, alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.xl },
  applyBtnText: { color: colors.white, fontWeight: '600', fontSize: 16 },
});
