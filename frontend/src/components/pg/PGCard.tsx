import React, { memo } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { colors, radius, shadows, space } from '@/styles/theme';
import { formatCurrency } from '@/utils/format';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { focusRing, webCursor, type InteractionState } from '@/components/ui/interaction';
import { displayCityName } from '@/hooks/useCities';
import { amenityIcon, amenityKey, amenityName, amenityShortLabel } from './amenities';
import type { PgListItem } from '@/types';

interface PGCardProps {
  listing: PgListItem;
  onPress: () => void;
  /** "grid" fills its column; "carousel" is a fixed-width card for horizontal rails. */
  variant?: 'grid' | 'carousel';
  style?: StyleProp<ViewStyle>;
}

/**
 * Marketplace listing card. Image first (4:3), then the three things people
 * scan for: where it is, what it costs, and what's included.
 */
export const PGCard = memo(function PGCard({ listing, onPress, variant = 'grid', style }: PGCardProps) {
  const all = listing.amenities ?? [];
  const amenities = all.slice(0, 3);
  const extra = all.length - amenities.length;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${listing.pgName}, ${listing.address}, ${listing.cityName}. From ${formatCurrency(listing.startingRent)} per month. ${listing.hasAvailability ? 'Rooms available' : 'Currently full'}.`}
      style={(state) => {
        const s = state as InteractionState;
        return [
          styles.card,
          variant === 'carousel' && styles.carousel,
          webCursor,
          s.pressed && styles.pressed,
          focusRing(s, 4),
          style,
        ];
      }}
    >
      {(state) => {
        const s = state as InteractionState;
        return (
          <>
            <View style={[styles.media, s.hovered && styles.mediaHover]}>
              {listing.thumbnailUrl ? (
                <Image
                  source={{ uri: listing.thumbnailUrl }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  transition={200}
                  recyclingKey={listing.pgId}
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <View style={[StyleSheet.absoluteFill, styles.placeholder]}>
                  <Icon name="image" size={28} color={colors.textMuted} />
                  <Text variant="caption" tone="muted">
                    Photos coming soon
                  </Text>
                </View>
              )}
              <View style={styles.mediaBadges}>
                {listing.hasAvailability ? (
                  <Badge label="Rooms available" tone="overlay" dot />
                ) : (
                  <Badge label="Currently full" tone="overlay" dot dotColor={colors.textMuted} />
                )}
              </View>
            </View>

            <View style={styles.body}>
              <View style={styles.titleRow}>
                <Text variant="h3" numberOfLines={1} style={styles.flex}>
                  {listing.pgName}
                </Text>
              </View>
              <View style={styles.locationRow}>
                <Icon name="map-pin" size={13} color={colors.textSecondary} />
                <Text variant="small" tone="secondary" numberOfLines={1} style={styles.flex}>
                  {listing.address}, {displayCityName(listing.cityName)}
                </Text>
              </View>

              {amenities.length > 0 ? (
                <View style={styles.amenities}>
                  {amenities.map((a) => (
                    <View key={amenityKey(a)} style={styles.amenity}>
                      <Icon name={amenityIcon(amenityName(a))} size={13} color={colors.textSecondary} />
                      <Text variant="caption" tone="secondary" numberOfLines={1}>
                        {amenityShortLabel(amenityName(a))}
                      </Text>
                    </View>
                  ))}
                  {extra > 0 ? (
                    <Text variant="caption" tone="muted">
                      +{extra} more
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.priceRow}>
                <Text variant="caption" tone="secondary">
                  From{' '}
                </Text>
                <Text variant="price">{formatCurrency(listing.startingRent)}</Text>
                <Text variant="small" tone="secondary">
                  {' '}
                  / month
                </Text>
              </View>
            </View>
          </>
        );
      }}
    </Pressable>
  );
});

export function PGCardSkeleton({ variant = 'grid', style }: { variant?: 'grid' | 'carousel'; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, variant === 'carousel' && styles.carousel, style]}>
      <View style={styles.media}>
        <Skeleton height="100%" radius={radius.lg} />
      </View>
      <View style={[styles.body, { gap: space[2] }]}>
        <Skeleton width="70%" height={16} />
        <Skeleton width="50%" height={12} />
        <Skeleton width="85%" height={12} />
        <Skeleton width="40%" height={16} style={{ marginTop: space[1] }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%' },
  carousel: { width: 264 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
  flex: { flex: 1 },
  media: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  mediaHover: { ...shadows.md },
  placeholder: { alignItems: 'center', justifyContent: 'center', gap: space[2], backgroundColor: colors.surfaceMuted },
  mediaBadges: { position: 'absolute', top: space[3], left: space[3] },
  body: { paddingTop: space[3], gap: space[1] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  amenities: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[3], rowGap: space[1], marginTop: space[1] },
  amenity: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: space[1.5] },
});
