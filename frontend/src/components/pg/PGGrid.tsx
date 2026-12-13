import React, { useCallback } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { colors, layout, space, useResponsive } from '@/styles/theme';
import { PGCard, PGCardSkeleton } from './PGCard';
import type { PgListItem } from '@/types';

interface PGGridProps {
  data: PgListItem[];
  loading?: boolean;
  /** Rendered in place of results (error/empty) when there is nothing to list. */
  emptyComponent?: React.ReactElement | null;
  header?: React.ReactElement | null;
  refreshing?: boolean;
  onRefresh?: () => void;
  onEndReached?: () => void;
  fetchingMore?: boolean;
  onPressItem: (item: PgListItem) => void;
  footer?: React.ReactElement | null;
}

const GAP = space[5];

/** Responsive listing grid: 1 column on phones, up to 4 on wide screens. */
export function PGGrid({
  data,
  loading,
  emptyComponent,
  header,
  refreshing = false,
  onRefresh,
  onEndReached,
  fetchingMore,
  onPressItem,
  footer,
}: PGGridProps) {
  const { gridColumns, gutter } = useResponsive();
  const columns = gridColumns;

  const renderItem = useCallback(
    ({ item }: { item: PgListItem }) => (
      <View style={[styles.cell, columns > 1 && { maxWidth: `${100 / columns}%`, paddingHorizontal: GAP / 2 }]}>
        <PGCard listing={item} onPress={() => onPressItem(item)} />
      </View>
    ),
    [columns, onPressItem],
  );

  const skeletons = (
    <View style={[styles.skeletonGrid, columns > 1 && { marginHorizontal: -GAP / 2 }]}>
      {Array.from({ length: Math.max(columns * 2, 3) }, (_, i) => (
        <View key={i} style={[styles.cell, { flexBasis: `${100 / columns}%`, maxWidth: `${100 / columns}%`, paddingHorizontal: columns > 1 ? GAP / 2 : 0, marginBottom: space[8] }]}>
          <PGCardSkeleton />
        </View>
      ))}
    </View>
  );

  return (
    <FlatList
      key={`grid-${columns}`}
      data={loading ? [] : data}
      numColumns={columns}
      keyExtractor={(item) => item.pgId}
      renderItem={renderItem}
      ListHeaderComponent={header ?? undefined}
      ListEmptyComponent={loading ? skeletons : (emptyComponent ?? undefined)}
      ListFooterComponent={
        <>
          {fetchingMore ? <ActivityIndicator style={styles.more} color={colors.primary} /> : null}
          {footer}
        </>
      }
      columnWrapperStyle={columns > 1 ? { marginHorizontal: -GAP / 2 } : undefined}
      contentContainerStyle={[styles.content, { paddingHorizontal: gutter }]}
      ItemSeparatorComponent={() => <View style={{ height: space[8] }} />}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        ) : undefined
      }
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: layout.maxContentWidth + 2 * space[8],
    alignSelf: 'center',
    paddingBottom: space[12],
  },
  cell: { flex: 1 },
  skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  more: { paddingVertical: space[6] },
});
