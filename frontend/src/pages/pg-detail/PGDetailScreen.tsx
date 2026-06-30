import React, { useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { pgApi } from '@/api/pg.api';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { QUERY_KEYS, STALE_TIMES } from '@/constants/query';
import { formatCurrency, formatPhoneDisplay, formatRoomType } from '@/utils';
import { colors, spacing, typography } from '@/styles/theme';
import type { BrowseStackParamList } from '@/navigation/types';

const { width } = Dimensions.get('window');

type Props = NativeStackScreenProps<BrowseStackParamList, 'PgDetail'>;

export function PGDetailScreen({ navigation, route }: Props) {
  const { pgId } = route.params;
  const [imageIndex, setImageIndex] = useState(0);

  const { data: pg, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.pgDetail(pgId),
    queryFn: async () => (await pgApi.getPg(pgId)).data,
    staleTime: STALE_TIMES.pgDetail,
    retry: (count, err) => {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) return false;
      return count < 3;
    },
  });

  const handleCall = () => {
    if (pg?.contactPhone) {
      void Linking.openURL(`tel:${pg.contactPhone}`);
    }
  };

  const handleDirections = () => {
    if (pg?.latitude != null && pg?.longitude != null) {
      void Linking.openURL(`geo:${pg.latitude},${pg.longitude}`);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error || !pg) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    return (
      <View style={styles.centered}>
        <EmptyState
          title={status === 404 ? 'Listing removed' : 'Failed to load'}
          message={status === 404 ? 'This PG is no longer available.' : 'Please try again.'}
        />
        <Button title="Go Back" variant="secondary" onPress={() => navigation.goBack()} style={styles.backBtn} />
        {status !== 404 && <Button title="Retry" onPress={() => refetch()} style={styles.backBtn} />}
      </View>
    );
  }

  const images = pg.images?.length ? pg.images : [];

  return (
    <View style={styles.container}>
      <ScrollView>
        <View style={styles.carousel}>
          {images.length > 0 ? (
            <Pressable
              onPress={() =>
                navigation.navigate('ImageGallery', {
                  images: images.map((i) => ({ url: i.url, mediaId: i.mediaId })),
                  initialIndex: imageIndex,
                })
              }
            >
              <Image source={{ uri: images[imageIndex]?.url }} style={styles.heroImage} contentFit="cover" />
            </Pressable>
          ) : (
            <View style={[styles.heroImage, styles.placeholder]}>
              <Text style={styles.placeholderText}>No images</Text>
            </View>
          )}
          <Pressable style={styles.backFab} onPress={() => navigation.goBack()}>
            <Text style={styles.backFabText}>←</Text>
          </Pressable>
          {images.length > 1 && (
            <View style={styles.dots}>
              {images.map((_, i) => (
                <Pressable key={i} onPress={() => setImageIndex(i)}>
                  <View style={[styles.dot, i === imageIndex && styles.dotActive]} />
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={styles.body}>
          <Text style={styles.title}>{pg.pgName}</Text>
          <Text style={styles.address}>{pg.address}</Text>
          <Text style={styles.city}>{pg.cityName}</Text>

          {pg.pgDescription ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Description</Text>
              <Text style={styles.description}>{pg.pgDescription}</Text>
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Amenities</Text>
            <View style={styles.amenityGrid}>
              {pg.amenities.map((a) => (
                <View key={a} style={styles.amenity}>
                  <Text style={styles.amenityText}>{a}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Available Rooms</Text>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.tableCell, styles.headerCell]}>Room Type</Text>
                <Text style={[styles.tableCell, styles.headerCell]}>Rent/month</Text>
                <Text style={[styles.tableCell, styles.headerCell]}>Status</Text>
              </View>
              {pg.rooms.map((room, i) => (
                <View key={i} style={styles.tableRow}>
                  <Text style={styles.tableCell}>{formatRoomType(room.roomType)}</Text>
                  <Text style={styles.tableCell}>{formatCurrency(room.monthlyRent)}</Text>
                  <Text style={styles.tableCell}>
                    <Text
                      style={[
                        styles.statusBadge,
                        room.availableRooms > 0 ? styles.available : styles.full,
                      ]}
                    >
                      {room.availableRooms > 0 ? 'Available' : 'Full'}
                    </Text>
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contact Owner</Text>
            <Text style={styles.contact}>{formatPhoneDisplay(pg.contactPhone)}</Text>
            <Text style={styles.contactName}>{pg.contactName}</Text>
          </View>

          {pg.latitude != null && pg.longitude != null && (
            <Button title="Directions" variant="secondary" onPress={handleDirections} style={styles.directionsBtn} />
          )}
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <Button title="Call Owner" onPress={handleCall} />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  centered: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  backBtn: { marginTop: spacing.md },
  carousel: { position: 'relative' },
  heroImage: { width, aspectRatio: 16 / 9 },
  placeholder: { backgroundColor: colors.surfaceVariant, alignItems: 'center', justifyContent: 'center' },
  placeholderText: { color: colors.textMuted },
  backFab: {
    position: 'absolute',
    top: 48,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backFabText: { fontSize: 20, color: colors.text },
  dots: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotActive: { width: 24, backgroundColor: colors.white },
  body: { padding: spacing.md },
  title: { ...typography.title, color: colors.text },
  address: { color: colors.textSecondary, marginTop: 4 },
  city: { color: colors.textSecondary, marginBottom: spacing.md },
  section: { marginBottom: spacing.lg },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: colors.text, marginBottom: 12 },
  description: { color: colors.text, lineHeight: 24 },
  amenityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amenity: { backgroundColor: colors.surfaceVariant, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, minWidth: '30%' },
  amenityText: { fontSize: 13, textAlign: 'center', color: colors.text },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, overflow: 'hidden' },
  tableHeader: { flexDirection: 'row', backgroundColor: colors.surfaceVariant },
  tableRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border },
  tableCell: { flex: 1, padding: 12, fontSize: 14, color: colors.text },
  headerCell: { fontWeight: '600' },
  statusBadge: { fontSize: 12, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  available: { backgroundColor: colors.successLight, color: colors.success },
  full: { backgroundColor: colors.errorLight, color: colors.error },
  contact: { fontSize: 16, color: colors.text, fontWeight: '500' },
  contactName: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
  directionsBtn: { marginBottom: 80 },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    padding: spacing.md,
  },
});
