import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, spacing, typography } from '@/styles/theme';
import { formatCurrency } from '@/utils/format';
import type { PgListItem } from '@/types';

interface PGCardProps {
  listing: PgListItem;
  onPress: () => void;
}

export function PGCard({ listing, onPress }: PGCardProps) {
  const amenityPreview = listing.amenities.slice(0, 3);
  const extraCount = listing.amenities.length - 3;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${listing.pgName}, ${listing.cityName}, from ${formatCurrency(listing.startingRent)}, ${listing.hasAvailability ? 'available' : 'full'}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.imageWrap}>
        {listing.thumbnailUrl ? (
          <Image source={{ uri: listing.thumbnailUrl }} style={styles.image} contentFit="cover" />
        ) : (
          <View style={[styles.image, styles.placeholder]}>
            <Text style={styles.placeholderText}>No image</Text>
          </View>
        )}
        {!listing.hasAvailability && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Full</Text>
          </View>
        )}
      </View>
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={1}>
          {listing.pgName}
        </Text>
        <Text style={styles.location} numberOfLines={1}>
          {listing.address}, {listing.cityName}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatCurrency(listing.startingRent)}</Text>
          <Text style={styles.perMonth}>/mo</Text>
        </View>
        <View style={styles.chips}>
          {amenityPreview.map((a) => (
            <View key={a} style={styles.chip}>
              <Text style={styles.chipText}>{a}</Text>
            </View>
          ))}
          {extraCount > 0 && (
            <View style={styles.chip}>
              <Text style={styles.chipText}>+{extraCount} more</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  pressed: { opacity: 0.9 },
  imageWrap: { position: 'relative' },
  image: { width: '100%', aspectRatio: 16 / 9 },
  placeholder: {
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: { color: colors.textMuted, fontSize: 14 },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: colors.errorLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { color: colors.error, fontSize: 12, fontWeight: '600' },
  content: { padding: spacing.md },
  title: { ...typography.title, fontSize: 18, color: colors.text },
  location: { ...typography.caption, color: colors.textSecondary, marginTop: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 8, gap: 4 },
  price: { ...typography.price, color: colors.primary },
  perMonth: { fontSize: 14, color: colors.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: {
    backgroundColor: colors.surfaceVariant,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  chipText: { fontSize: 12, color: colors.text },
});
