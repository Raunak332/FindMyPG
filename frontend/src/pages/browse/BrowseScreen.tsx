import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { pgApi } from '@/api/pg.api';
import { PGCard } from '@/components/pg/PGCard';
import { PGCardSkeleton } from '@/components/ui/EmptyState';
import { EmptyState } from '@/components/ui/EmptyState';
import { SortChipRow } from '@/components/ui/SortChipRow';
import { ScreenHeader } from '@/components/layout/ScreenContainer';
import { DEFAULT_PG_SORT, PG_PAGE_SIZE, QUERY_KEYS, STALE_TIMES } from '@/constants/query';
import { colors, spacing } from '@/styles/theme';
import type { BrowseStackParamList } from '@/navigation/types';
import type { PgListItem } from '@/types';

type Props = NativeStackScreenProps<BrowseStackParamList, 'BrowseList'>;

export function BrowseScreen({ navigation }: Props) {
  const [sort, setSort] = useState(DEFAULT_PG_SORT);

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, refetch, isRefetching, error } =
    useInfiniteQuery({
      queryKey: ['pgs', 'list', sort],
      queryFn: async ({ pageParam = 0 }) => {
        const { data: res } = await pgApi.listPgs({ page: pageParam, size: PG_PAGE_SIZE, sort });
        return res;
      },
      initialPageParam: 0,
      getNextPageParam: (last) =>
        last.page + 1 < last.totalPages ? last.page + 1 : undefined,
      staleTime: STALE_TIMES.pgsList,
    });

  const listings = data?.pages.flatMap((p) => p.content) ?? [];

  const renderItem = useCallback(
    ({ item }: { item: PgListItem }) => (
      <PGCard listing={item} onPress={() => navigation.navigate('PgDetail', { pgId: item.pgId })} />
    ),
    [navigation],
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Browse PGs"
        subtitle={data ? `${data.pages[0]?.totalElements ?? 0} properties available` : undefined}
        right={
          <Pressable onPress={() => refetch()} disabled={isRefetching}>
            <Text style={styles.refresh}>{isRefetching ? '↻' : '↻'}</Text>
          </Pressable>
        }
      />
      <SortChipRow value={sort} onChange={setSort} />
      {isLoading ? (
        <View style={styles.list}>
          <PGCardSkeleton />
          <PGCardSkeleton />
          <PGCardSkeleton />
        </View>
      ) : error ? (
        <EmptyState title="Failed to load" message="Pull to refresh or try again." />
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.pgId}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
          onEndReached={() => hasNextPage && fetchNextPage()}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <EmptyState title="No PGs listed yet" message="Check back later for new listings." />
          }
          ListFooterComponent={
            isFetchingNextPage ? <ActivityIndicator style={styles.footer} color={colors.primary} /> : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.md },
  refresh: { fontSize: 20, color: colors.textSecondary },
  footer: { paddingVertical: spacing.md },
});
