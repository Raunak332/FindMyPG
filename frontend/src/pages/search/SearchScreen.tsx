import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { BottomSheetMethods } from '@expo/ui/community/bottom-sheet';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { pgApi } from '@/api/pg.api';
import { PGGrid } from '@/components/pg/PGGrid';
import { EmptyState } from '@/components/ui/EmptyState';
import { Chip } from '@/components/ui/Chip';
import { FilterChip } from '@/components/ui/FilterChip';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { focusRing, webCursor, type InteractionState } from '@/components/ui/interaction';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { FilterSheet } from '@/components/search/FilterSheet';
import { SortSheet } from '@/components/search/SortSheet';
import { budgetLabel } from '@/components/search/budget';
import { displayCityName, useAmenities, useCities } from '@/hooks/useCities';
import { DEFAULT_PG_SORT, PG_PAGE_SIZE, PG_SORT_OPTIONS, QUERY_KEYS, STALE_TIMES } from '@/constants/query';
import { colors, layout, radius, shadows, space, useResponsive } from '@/styles/theme';
import type { SearchStackParamList } from '@/navigation/types';
import type { PgListItem, RoomType, SearchFilters } from '@/types';

type Props = NativeStackScreenProps<SearchStackParamList, 'SearchHome'>;

const QUICK_ROOM_TYPES: { value: RoomType; label: string }[] = [
  { value: 'SINGLE', label: 'Single' },
  { value: 'DOUBLE', label: 'Double sharing' },
  { value: 'TRIPLE', label: 'Triple sharing' },
];

export function SearchScreen({ navigation, route }: Props) {
  const params = route.params;
  const filterSheetRef = useRef<BottomSheetMethods>(null);
  const sortSheetRef = useRef<BottomSheetMethods>(null);
  const [applied, setApplied] = useState<SearchFilters>({
    cityId: params?.cityId,
    availability: params?.availability,
  });
  const [sort, setSort] = useState(DEFAULT_PG_SORT);
  const [sheetOpenId, setSheetOpenId] = useState(0);
  const { gutter } = useResponsive();

  const { data: cities } = useCities();
  const { data: amenities } = useAmenities();

  const openFilters = useCallback(() => {
    setSheetOpenId((n) => n + 1);
    filterSheetRef.current?.present();
  }, []);

  // Re-apply params when arriving from Home (city tile, "see all", search bar) or a deep link.
  useEffect(() => {
    if (!params?.requestId && params?.cityId === undefined) return;
    if (params?.cityId !== undefined || params?.availability) {
      setApplied({ cityId: params.cityId, availability: params.availability });
    }
    if (params?.openFilters) {
      const t = setTimeout(openFilters, 250);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [params?.requestId, params?.cityId, params?.availability, params?.openFilters, openFilters]);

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
  const total = data?.pages[0]?.totalElements ?? 0;

  const city = cities?.find((c) => c.cityId === applied.cityId);
  const cityName = city ? displayCityName(city.name) : undefined;
  const budget = budgetLabel(applied);
  const sortLabel = PG_SORT_OPTIONS.find((o) => o.value === sort)?.label ?? 'Newest';

  const filterCount =
    (applied.cityId !== undefined ? 1 : 0) +
    (applied.roomType ? 1 : 0) +
    (applied.availability ? 1 : 0) +
    (budget ? 1 : 0) +
    (applied.amenityIds?.length ?? 0);

  const appliedChips = useMemo(() => {
    const chips: { key: string; label: string; onClear: () => void }[] = [];
    if (budget) {
      chips.push({ key: 'budget', label: budget, onClear: () => setApplied((f) => ({ ...f, minRent: undefined, maxRent: undefined })) });
    }
    applied.amenityIds?.forEach((id) => {
      const a = amenities?.find((x) => x.amenityId === id);
      if (a) {
        chips.push({
          key: `amenity-${id}`,
          label: a.name,
          onClear: () => setApplied((f) => ({ ...f, amenityIds: f.amenityIds?.filter((x) => x !== id) })),
        });
      }
    });
    return chips;
  }, [applied, amenities, budget]);

  const openPg = useCallback((item: PgListItem) => navigation.navigate('PgDetail', { pgId: item.pgId }), [navigation]);

  const header = (
    <View style={styles.resultsHeader}>
      <View style={styles.flex}>
        <Text variant="h2" accessibilityRole="header">
          {isLoading ? 'Searching…' : `${total.toLocaleString('en-IN')} ${total === 1 ? 'PG' : 'PGs'}`}
          {cityName ? ` in ${cityName}` : ''}
        </Text>
        {!isLoading && filterCount > 0 ? (
          <Text variant="small" tone="secondary">
            Matching your filters
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={() => sortSheetRef.current?.present()}
        accessibilityRole="button"
        accessibilityLabel={`Sort: ${sortLabel}`}
        hitSlop={8}
        style={(state) => {
          const s = state as InteractionState;
          return [styles.sortBtn, webCursor, (s.hovered || s.pressed) && styles.sortBtnActive, focusRing(s)];
        }}
      >
        <Icon name="bar-chart-2" size={14} color={colors.text} />
        <Text variant="smallStrong">{sortLabel}</Text>
        <Icon name="chevron-down" size={14} color={colors.text} />
      </Pressable>
    </View>
  );

  return (
    <ScreenContainer>
      {/* Search / location bar */}
      <View style={[styles.top, { paddingHorizontal: gutter }]}>
        <View style={styles.topInner}>
          <Pressable
            onPress={openFilters}
            accessibilityRole="search"
            accessibilityLabel={`Location: ${cityName ?? 'All cities'}. Change search`}
            style={(state) => {
              const s = state as InteractionState;
              return [styles.locationBar, webCursor, (s.hovered || s.pressed) && styles.locationBarActive, focusRing(s)];
            }}
          >
            <Icon name="search" size={18} color={colors.text} />
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {cityName ?? 'All cities'}
              </Text>
              <Text variant="caption" tone="secondary" numberOfLines={1}>
                {[budget ?? 'Any budget', applied.roomType ? QUICK_ROOM_TYPES.find((r) => r.value === applied.roomType)?.label : 'Any room'].join(' · ')}
              </Text>
            </View>
            {applied.cityId !== undefined ? (
              <IconButton
                icon="x"
                size={32}
                variant="tinted"
                accessibilityLabel="Clear city"
                onPress={() => setApplied((f) => ({ ...f, cityId: undefined }))}
              />
            ) : null}
          </Pressable>
          <IconButton icon="sliders" variant="surface" size={52} accessibilityLabel="Open filters" onPress={openFilters} />
        </View>

        {/* Quick filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -gutter }}
          contentContainerStyle={[styles.quickRow, { paddingHorizontal: gutter }]}
        >
          <Chip label="Filters" icon="sliders" count={filterCount || undefined} onPress={openFilters} size="sm" />
          <Chip
            label="Available now"
            icon="check-circle"
            size="sm"
            selected={applied.availability === 'AVAILABLE'}
            onPress={() => setApplied((f) => ({ ...f, availability: f.availability ? undefined : 'AVAILABLE' }))}
          />
          {QUICK_ROOM_TYPES.map((rt) => (
            <Chip
              key={rt.value}
              label={rt.label}
              size="sm"
              selected={applied.roomType === rt.value}
              onPress={() => setApplied((f) => ({ ...f, roomType: f.roomType === rt.value ? undefined : rt.value }))}
            />
          ))}
          <Chip label={budget ?? 'Budget'} size="sm" dropdown selected={!!budget} onPress={openFilters} />
        </ScrollView>

        {appliedChips.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -gutter }}
            contentContainerStyle={[styles.appliedRow, { paddingHorizontal: gutter }]}
          >
            {appliedChips.map((c) => (
              <FilterChip key={c.key} label={c.label} onRemove={c.onClear} />
            ))}
          </ScrollView>
        ) : null}
      </View>

      <PGGrid
        data={listings}
        loading={isLoading}
        header={header}
        onPressItem={openPg}
        refreshing={isRefetching}
        onRefresh={() => void refetch()}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        }}
        fetchingMore={isFetchingNextPage}
        emptyComponent={
          error ? (
            <EmptyState
              icon="cloud-off"
              tone="danger"
              title="Search didn't go through"
              message="Check your connection and try again."
              actionLabel="Try again"
              onAction={() => void refetch()}
            />
          ) : (
            <EmptyState
              icon="search"
              title="No PGs match these filters"
              message="Try a wider budget, another room type, or fewer amenities."
              actionLabel={filterCount > 0 ? 'Clear all filters' : undefined}
              onAction={filterCount > 0 ? () => setApplied({}) : undefined}
              secondaryActionLabel="Edit filters"
              onSecondaryAction={openFilters}
            />
          )
        }
      />

      <FilterSheet
        sheetRef={filterSheetRef}
        applied={applied}
        openId={sheetOpenId}
        cities={cities}
        amenities={amenities}
        onApply={setApplied}
      />
      <SortSheet sheetRef={sortSheetRef} value={sort} onChange={setSort} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    paddingTop: space[2],
    paddingBottom: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  topInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
  },
  locationBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 52,
    paddingLeft: space[4],
    paddingRight: space[2],
    paddingVertical: space[1.5],
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  locationBarActive: { borderColor: colors.borderStrong },
  quickRow: { gap: space[2], paddingTop: space[3] },
  appliedRow: { gap: space[2], paddingTop: space[2] },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingTop: space[5],
    paddingBottom: space[5],
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1.5],
    height: 34,
    paddingHorizontal: space[3],
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
  },
  sortBtnActive: { backgroundColor: colors.border },
});
