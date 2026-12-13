import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { pgApi } from '@/api/pg.api';
import { usersApi } from '@/api/users.api';
import { PGCard, PGCardSkeleton } from '@/components/pg/PGCard';
import { PGGrid } from '@/components/pg/PGGrid';
import { EmptyState } from '@/components/ui/EmptyState';
import { Chip } from '@/components/ui/Chip';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { focusRing, webCursor, type InteractionState } from '@/components/ui/interaction';
import { BrandMark } from '@/components/layout/BrandMark';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { displayCityName, useCities } from '@/hooks/useCities';
import { DEFAULT_PG_SORT, PG_PAGE_SIZE, PG_SORT_OPTIONS, QUERY_KEYS, STALE_TIMES } from '@/constants/query';
import { colors, radius, shadows, space, useResponsive } from '@/styles/theme';
import type { BrowseStackParamList, MainTabParamList, SearchStackParamList } from '@/navigation/types';
import type { PgListItem } from '@/types';

type Props = NativeStackScreenProps<BrowseStackParamList, 'BrowseList'>;

export function BrowseScreen({ navigation }: Props) {
  const [sort, setSort] = useState(DEFAULT_PG_SORT);
  const { isTablet, gutter } = useResponsive();
  const tabNav = navigation.getParent<BottomTabNavigationProp<MainTabParamList>>();

  const goToSearch = useCallback(
    (params: SearchStackParamList['SearchHome'] = {}) => {
      tabNav?.navigate('SearchTab', {
        screen: 'SearchHome',
        params: { ...params, requestId: Date.now() },
      });
    },
    [tabNav],
  );

  const { data: profile } = useQuery({
    queryKey: QUERY_KEYS.usersMe,
    queryFn: async () => (await usersApi.getMe()).data,
    staleTime: STALE_TIMES.usersMe,
  });
  const { data: cities } = useCities();

  const available = useQuery({
    queryKey: ['pgs', 'available-now'],
    queryFn: async () =>
      (await pgApi.searchPgs({ availability: 'AVAILABLE', page: 0, size: 10, sort: 'createdAt,desc' })).data,
    staleTime: STALE_TIMES.pgsSearch,
  });

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, refetch, isRefetching, error } =
    useInfiniteQuery({
      queryKey: ['pgs', 'list', sort],
      queryFn: async ({ pageParam = 0 }) => {
        const { data: res } = await pgApi.listPgs({ page: pageParam, size: PG_PAGE_SIZE, sort });
        return res;
      },
      initialPageParam: 0,
      getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
      staleTime: STALE_TIMES.pgsList,
    });

  const listings = data?.pages.flatMap((p) => p.content) ?? [];
  const total = data?.pages[0]?.totalElements;
  const firstName = profile?.fullName?.trim().split(/\s+/)[0];
  const openPg = useCallback((item: PgListItem) => navigation.navigate('PgDetail', { pgId: item.pgId }), [navigation]);

  const header = (
    <View>
      {/* Top bar */}
      <View style={styles.topBar}>
        <BrandMark size={30} withWordmark />
        <Pressable
          onPress={() => tabNav?.navigate('AccountTab', { screen: 'AccountHome' })}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          style={(s) => [webCursor, focusRing(s as InteractionState)]}
        >
          <Avatar name={profile?.fullName} uri={profile?.profilePhotoUrl} size={36} />
        </Pressable>
      </View>

      {/* Hero */}
      <View style={[styles.hero, isTablet && styles.heroTablet]}>
        <Text variant="body" tone="secondary">
          {firstName ? `Hi ${firstName},` : 'Welcome,'}
        </Text>
        <Text variant={isTablet ? 'display' : 'h1'} accessibilityRole="header" style={styles.heroTitle}>
          Find a PG that feels like home.
        </Text>

        <Pressable
          onPress={() => goToSearch({ openFilters: true })}
          accessibilityRole="search"
          accessibilityLabel="Search PGs by city, budget and room type"
          style={(state) => {
            const s = state as InteractionState;
            return [styles.searchBar, webCursor, (s.hovered || s.pressed) && styles.searchBarActive, focusRing(s)];
          }}
        >
          <View style={styles.searchIcon}>
            <Icon name="search" size={18} color={colors.white} />
          </View>
          <View style={styles.flex}>
            <Text variant="bodyStrong">Where do you want to live?</Text>
            <Text variant="small" tone="secondary" numberOfLines={1}>
              City · Budget · Room type · Amenities
            </Text>
          </View>
          <Icon name="sliders" size={18} color={colors.text} />
        </Pressable>
      </View>

      {/* Explore by city */}
      {cities && cities.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle title="Explore by city" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -gutter }}
            contentContainerStyle={[styles.rail, { paddingHorizontal: gutter }]}
          >
            {cities.map((c, i) => (
              <Pressable
                key={c.cityId}
                onPress={() => goToSearch({ cityId: c.cityId })}
                accessibilityRole="button"
                accessibilityLabel={`PGs in ${displayCityName(c.name)}`}
                style={(state) => {
                  const s = state as InteractionState;
                  return [
                    styles.cityTile,
                    i === 0 && styles.cityTileFeatured,
                    webCursor,
                    (s.hovered || s.pressed) && (i === 0 ? styles.cityTileFeaturedActive : styles.cityTileActive),
                    focusRing(s),
                  ];
                }}
              >
                <Icon name="map-pin" size={18} color={i === 0 ? colors.accent : colors.primary} />
                <View>
                  <Text variant="bodyStrong" tone={i === 0 ? 'inverse' : 'default'}>
                    {displayCityName(c.name)}
                  </Text>
                  <Text variant="caption" style={{ color: i === 0 ? 'rgba(255,255,255,0.75)' : colors.textSecondary }}>
                    {i === 0 ? 'Most popular' : 'Browse PGs'}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Available now rail */}
      {available.isLoading || (available.data?.content.length ?? 0) > 0 ? (
        <View style={styles.section}>
          <SectionTitle
            title="Rooms available now"
            subtitle="Move in soon. These PGs have open beds."
            actionLabel={available.data && available.data.totalElements > available.data.content.length ? 'See all' : undefined}
            onAction={() => goToSearch({ availability: 'AVAILABLE' })}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -gutter }}
            contentContainerStyle={[styles.cardRail, { paddingHorizontal: gutter }]}
          >
            {available.isLoading
              ? [0, 1, 2].map((i) => <PGCardSkeleton key={i} variant="carousel" />)
              : available.data?.content.map((item) => (
                  <PGCard key={item.pgId} listing={item} variant="carousel" onPress={() => openPg(item)} />
                ))}
          </ScrollView>
        </View>
      ) : null}

      {/* All listings */}
      <View style={[styles.section, styles.listHeader]}>
        <SectionTitle
          title="All PGs"
          subtitle={total !== undefined ? `${total.toLocaleString('en-IN')} ${total === 1 ? 'listing' : 'listings'}` : undefined}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -gutter }}
          contentContainerStyle={[styles.sortRow, { paddingHorizontal: gutter }]}
        >
          {PG_SORT_OPTIONS.map((o) => (
            <Chip key={o.value} label={o.label} size="sm" selected={sort === o.value} onPress={() => setSort(o.value)} />
          ))}
        </ScrollView>
      </View>
    </View>
  );

  return (
    <ScreenContainer>
      <PGGrid
        data={listings}
        loading={isLoading}
        header={header}
        onPressItem={openPg}
        refreshing={isRefetching}
        onRefresh={() => {
          void refetch();
          void available.refetch();
        }}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        }}
        fetchingMore={isFetchingNextPage}
        emptyComponent={
          error ? (
            <EmptyState
              icon="cloud-off"
              tone="danger"
              title="We couldn't load listings"
              message="Check your connection and try again."
              actionLabel="Try again"
              onAction={() => void refetch()}
            />
          ) : (
            <EmptyState
              icon="home"
              title="No PGs listed yet"
              message="New listings are being added. Pull down to refresh, or check back soon."
            />
          )
        }
      />
    </ScreenContainer>
  );
}

function SectionTitle({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionTitle}>
      <View style={styles.flex}>
        <Text variant="h2" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" tone="secondary" style={styles.sectionSubtitle}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          hitSlop={8}
          style={(s) => [styles.sectionAction, webCursor, focusRing(s as InteractionState)]}
        >
          <Text variant="smallStrong" style={styles.underline}>
            {actionLabel}
          </Text>
          <Icon name="arrow-right" size={14} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space[2],
    paddingBottom: space[3],
  },
  hero: { paddingTop: space[4], paddingBottom: space[2] },
  heroTablet: { paddingTop: space[8], maxWidth: 640 },
  heroTitle: { marginTop: space[1], marginBottom: space[5] },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    paddingLeft: space[3],
    paddingRight: space[5],
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.md,
  },
  searchBarActive: { borderColor: colors.borderStrong },
  searchIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { marginTop: space[8] },
  sectionTitle: { flexDirection: 'row', alignItems: 'flex-end', gap: space[3], marginBottom: space[4] },
  sectionSubtitle: { marginTop: 2 },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  underline: { textDecorationLine: 'underline' },
  rail: { gap: space[3] },
  cardRail: { gap: space[4] },
  cityTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    paddingLeft: space[4],
    paddingRight: space[5],
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cityTileActive: { borderColor: colors.borderStrong, backgroundColor: colors.surfaceMuted },
  cityTileFeatured: { backgroundColor: colors.primaryDeep, borderColor: colors.primaryDeep },
  cityTileFeaturedActive: { backgroundColor: colors.primaryPressed },
  listHeader: { marginBottom: space[5] },
  sortRow: { gap: space[2] },
});
