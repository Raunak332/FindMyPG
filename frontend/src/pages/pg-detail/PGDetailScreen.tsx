import React, { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { pgApi } from '@/api/pg.api';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Text } from '@/components/ui/Text';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Badge } from '@/components/ui/Badge';
import { Divider } from '@/components/ui/Divider';
import { Avatar } from '@/components/ui/Avatar';
import { Skeleton } from '@/components/ui/Skeleton';
import { focusRing, webCursor, type InteractionState } from '@/components/ui/interaction';
import { amenityIcon, amenityKey, amenityName } from '@/components/pg/amenities';
import { callNumber, openDirections, openWhatsApp, sharePg } from '@/components/pg/contact';
import { QUERY_KEYS, STALE_TIMES } from '@/constants/query';
import { displayCityName } from '@/hooks/useCities';
import { formatCurrency, formatPhoneDisplay, roomTypeDetails } from '@/utils';
import { colors, layout, radius, shadows, space, useResponsive } from '@/styles/theme';
import type { BrowseStackParamList } from '@/navigation/types';
import type { PgDetail, PgImage } from '@/types';

type Props = NativeStackScreenProps<BrowseStackParamList, 'PgDetail'>;

const AMENITY_PREVIEW = 8;
const DESCRIPTION_PREVIEW = 260;

export function PGDetailScreen({ navigation, route }: Props) {
  const { pgId } = route.params;
  const { isDesktop, isTablet, gutter } = useResponsive();
  const insets = useSafeAreaInsets();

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

  const [headerSolid, setHeaderSolid] = useState(false);
  const goBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('BrowseList'));

  if (isLoading) return <DetailSkeleton onBack={goBack} />;

  if (error || !pg) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    const removed = status === 404;
    return (
      <SafeAreaView style={styles.centered}>
        <EmptyState
          icon={removed ? 'home' : 'cloud-off'}
          tone={removed ? 'neutral' : 'danger'}
          title={removed ? 'This listing is no longer available' : "We couldn't load this PG"}
          message={removed ? 'The owner may have removed it. There are plenty of others to explore.' : 'Check your connection and try again.'}
          actionLabel={removed ? 'Browse other PGs' : 'Try again'}
          onAction={removed ? goBack : () => void refetch()}
          secondaryActionLabel={removed ? undefined : 'Go back'}
          onSecondaryAction={removed ? undefined : goBack}
        />
      </SafeAreaView>
    );
  }

  const images = [...(pg.images ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const rooms = pg.rooms ?? [];
  const startingRent = rooms.length ? Math.min(...rooms.map((r) => r.monthlyRent)) : undefined;
  const availableBeds = rooms.reduce((sum, r) => sum + r.availableRooms, 0);
  const openGallery = (index: number) =>
    navigation.navigate('ImageGallery', {
      images: images.map((i) => ({ url: i.url, mediaId: i.mediaId })),
      initialIndex: index,
    });
  const whatsappMessage = `Hi, I found ${pg.pgName} on FindMyPG and would like to know more about room availability.`;

  const content = (
    <DetailBody
      pg={pg}
      availableBeds={availableBeds}
      startingRent={startingRent}
      isTablet={isTablet}
    />
  );

  // ── Desktop / large tablet: gallery mosaic + two columns with a booking card ──
  if (isDesktop) {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={[styles.desktopScroll, { paddingHorizontal: gutter }]}>
          <View style={styles.desktopInner}>
            <View style={styles.desktopTopBar}>
              <Button title="Back" variant="ghost" leftIcon="arrow-left" size="sm" fullWidth={false} onPress={goBack} />
              <Button title="Share" variant="ghost" leftIcon="share" size="sm" fullWidth={false} onPress={() => void sharePg(pg.pgId, pg.pgName)} />
            </View>
            <GalleryMosaic images={images} onOpen={openGallery} />
            <View style={styles.desktopColumns}>
              <View style={styles.desktopMain}>{content}</View>
              <View style={styles.desktopAside}>
                <ContactCard
                  pg={pg}
                  startingRent={startingRent}
                  availableBeds={availableBeds}
                  onCall={() => callNumber(pg.contactPhone)}
                  onWhatsApp={() => openWhatsApp(pg.contactPhone, whatsappMessage)}
                />
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ── Mobile / tablet ──
  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const solid = e.nativeEvent.contentOffset.y > 220;
          if (solid !== headerSolid) setHeaderSolid(solid);
        }}
      >
        <GalleryPager images={images} onOpen={openGallery} />
        <View style={[styles.mobileBody, { paddingHorizontal: gutter }]}>{content}</View>
      </ScrollView>

      {/* Floating controls over the photo; become a solid header once the photo scrolls away. */}
      <View
        style={[
          styles.topBar,
          { paddingTop: insets.top + space[2], paddingHorizontal: gutter - space[1] },
          headerSolid && styles.topBarSolid,
        ]}
        pointerEvents="box-none"
      >
        <IconButton icon="arrow-left" variant={headerSolid ? 'plain' : 'floating'} accessibilityLabel="Go back" onPress={goBack} />
        <View style={styles.topBarTitle} pointerEvents="none">
          {headerSolid ? (
            <Text variant="h3" numberOfLines={1}>
              {pg.pgName}
            </Text>
          ) : null}
        </View>
        <IconButton icon="share" variant={headerSolid ? 'plain' : 'floating'} accessibilityLabel="Share this PG" onPress={() => void sharePg(pg.pgId, pg.pgName)} />
      </View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, space[3]), paddingHorizontal: gutter }]}>
        <View style={styles.flex}>
          {startingRent !== undefined ? (
            <>
              <View style={styles.priceRow}>
                <Text variant="priceLarge">{formatCurrency(startingRent)}</Text>
                <Text variant="small" tone="secondary">
                  {' '}
                  / month
                </Text>
              </View>
              <Text variant="caption" tone={availableBeds > 0 ? 'success' : 'muted'} numberOfLines={1}>
                {availableBeds > 0 ? 'Rooms available' : 'Currently full'}
              </Text>
            </>
          ) : (
            <Text variant="smallStrong">Call for pricing</Text>
          )}
        </View>
        <IconButton
          icon="message-circle"
          variant="surface"
          size={48}
          accessibilityLabel="Message the owner on WhatsApp"
          onPress={() => openWhatsApp(pg.contactPhone, whatsappMessage)}
        />
        <Button title="Call owner" leftIcon="phone" fullWidth={false} onPress={() => callNumber(pg.contactPhone)} />
      </View>
    </View>
  );
}

// ─── Body ──────────────────────────────────────────────────────────────────

function DetailBody({
  pg,
  availableBeds,
  startingRent,
  isTablet,
}: {
  pg: PgDetail;
  availableBeds: number;
  startingRent?: number;
  isTablet: boolean;
}) {
  const [showAllAmenities, setShowAllAmenities] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const rooms = pg.rooms ?? [];
  const amenities = pg.amenities ?? [];
  const visibleAmenities = showAllAmenities ? amenities : amenities.slice(0, AMENITY_PREVIEW);
  const description = pg.pgDescription?.trim();
  const longDescription = !!description && description.length > DESCRIPTION_PREVIEW;
  const totalRooms = rooms.reduce((s, r) => s + r.totalRooms, 0);

  return (
    <View>
      {/* Title block */}
      <View style={styles.titleBlock}>
        <View style={styles.badgeRow}>
          {availableBeds > 0 ? (
            <Badge tone="success" dot label={`${availableBeds} ${availableBeds === 1 ? 'room' : 'rooms'} available`} />
          ) : (
            <Badge tone="neutral" dot label="Currently full" />
          )}
          {startingRent !== undefined ? <Badge tone="brand" label={`From ${formatCurrency(startingRent)}/mo`} /> : null}
        </View>
        <Text variant={isTablet ? 'display' : 'h1'} accessibilityRole="header">
          {pg.pgName}
        </Text>
        <View style={styles.locationRow}>
          <Icon name="map-pin" size={15} color={colors.textSecondary} />
          <Text variant="body" tone="secondary" style={styles.flex}>
            {pg.address}, {displayCityName(pg.cityName)}
          </Text>
        </View>
      </View>

      {/* Highlights */}
      <View style={styles.highlights}>
        <Highlight
          icon="layers"
          title={rooms.length ? `${rooms.length} room ${rooms.length === 1 ? 'type' : 'types'}` : 'Room details on call'}
          subtitle={
            rooms.length
              ? `${rooms.map((r) => roomTypeDetails(r.roomType).short).join(', ')} · ${totalRooms} rooms in total`
              : 'Ask the owner about room options'
          }
        />
        <Highlight
          icon="phone-call"
          title="Talk to the owner directly"
          subtitle={`Call or WhatsApp ${pg.contactName} to ask questions or plan a visit.`}
        />
        {amenities.length > 0 ? (
          <Highlight
            icon="check-square"
            title={`${amenities.length} amenities included`}
            subtitle={amenities.slice(0, 3).map(amenityName).join(', ') + (amenities.length > 3 ? ' and more' : '')}
          />
        ) : null}
      </View>

      {description ? (
        <Section title="About this PG">
          <Text variant="body" style={styles.description}>
            {longDescription && !expanded ? `${description.slice(0, DESCRIPTION_PREVIEW).trimEnd()}…` : description}
          </Text>
          {longDescription ? (
            <LinkButton label={expanded ? 'Show less' : 'Read more'} onPress={() => setExpanded((v) => !v)} />
          ) : null}
        </Section>
      ) : null}

      <Section title="Room options" subtitle="Monthly rent per bed">
        {rooms.length === 0 ? (
          <Text variant="body" tone="secondary">
            The owner hasn't listed room options yet. Call to ask about availability.
          </Text>
        ) : (
          <View style={[styles.rooms, isTablet && styles.roomsTablet]}>
            {rooms.map((room, i) => {
              const d = roomTypeDetails(room.roomType);
              const open = room.availableRooms > 0;
              return (
                <View key={room.roomId ?? `${room.roomType}-${i}`} style={[styles.roomCard, isTablet && styles.roomCardTablet]}>
                  <View style={styles.roomTop}>
                    <View style={styles.roomIcon}>
                      <Icon name={d.occupancy === 1 ? 'user' : 'users'} size={18} color={colors.primary} />
                    </View>
                    <View style={styles.flex}>
                      <Text variant="h3">{d.label}</Text>
                      <Text variant="small" tone="secondary">
                        {d.occupancy} {d.occupancy === 1 ? 'person' : 'people'} per room
                      </Text>
                    </View>
                  </View>
                  <View style={styles.roomBottom}>
                    <View style={styles.priceRow}>
                      <Text variant="price">{formatCurrency(room.monthlyRent)}</Text>
                      <Text variant="small" tone="secondary">
                        {' '}
                        / month
                      </Text>
                    </View>
                    {open ? (
                      <Badge tone="success" dot label={`${room.availableRooms} of ${room.totalRooms} available`} />
                    ) : (
                      <Badge tone="neutral" label="Full" />
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Section>

      {amenities.length > 0 ? (
        <Section title="What this PG offers">
          <View style={styles.amenityGrid}>
            {visibleAmenities.map((a) => (
              <View key={amenityKey(a)} style={styles.amenityItem}>
                <Icon name={amenityIcon(amenityName(a))} size={20} color={colors.text} />
                <Text variant="body">{amenityName(a)}</Text>
              </View>
            ))}
          </View>
          {amenities.length > AMENITY_PREVIEW ? (
            <Button
              title={showAllAmenities ? 'Show fewer' : `Show all ${amenities.length} amenities`}
              variant="outline"
              fullWidth={false}
              onPress={() => setShowAllAmenities((v) => !v)}
              style={styles.sectionButton}
            />
          ) : null}
        </Section>
      ) : null}

      <Section title="Location">
        <View style={styles.locationCard}>
          <View style={styles.locationIcon}>
            <Icon name="map-pin" size={20} color={colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{pg.address}</Text>
            <Text variant="small" tone="secondary">
              {displayCityName(pg.cityName)}
            </Text>
          </View>
        </View>
        {pg.latitude != null && pg.longitude != null ? (
          <Button
            title="Get directions"
            variant="outline"
            leftIcon="navigation"
            fullWidth={false}
            onPress={() => openDirections(pg.latitude!, pg.longitude!)}
            style={styles.sectionButton}
          />
        ) : null}
      </Section>

      <Section title="Owner">
        <View style={styles.ownerRow}>
          <Avatar name={pg.contactName} size={52} />
          <View style={styles.flex}>
            <Text variant="h3">{pg.contactName}</Text>
            <Text variant="body" tone="secondary">
              {formatPhoneDisplay(pg.contactPhone)}
            </Text>
          </View>
        </View>
      </Section>

      <Section title="Before you visit" subtitle="Worth confirming with the owner on your call">
        <View style={styles.checklist}>
          {[
            'Security deposit and notice period',
            'Meal timings and what food is included',
            'Gate timings and visitor policy',
            'How electricity and other bills are charged',
          ].map((q) => (
            <View key={q} style={styles.checkItem}>
              <Icon name="check" size={16} color={colors.primary} />
              <Text variant="body" style={styles.flex}>
                {q}
              </Text>
            </View>
          ))}
        </View>
      </Section>
    </View>
  );
}

function Highlight({ icon, title, subtitle }: { icon: IconName; title: string; subtitle: string }) {
  return (
    <View style={styles.highlight}>
      <Icon name={icon} size={22} color={colors.text} />
      <View style={styles.flex}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="small" tone="secondary">
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <View>
      <Divider />
      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text variant="h2" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="small" tone="secondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
        {children}
      </View>
    </View>
  );
}

function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={(s) => [styles.linkButton, webCursor, focusRing(s as InteractionState)]}
    >
      <Text variant="bodyStrong" style={styles.underline}>
        {label}
      </Text>
      <Icon name="chevron-right" size={16} color={colors.text} />
    </Pressable>
  );
}

// ─── Contact card (desktop) ────────────────────────────────────────────────

function ContactCard({
  pg,
  startingRent,
  availableBeds,
  onCall,
  onWhatsApp,
}: {
  pg: PgDetail;
  startingRent?: number;
  availableBeds: number;
  onCall: () => void;
  onWhatsApp: () => void;
}) {
  return (
    <View style={styles.contactCard}>
      {startingRent !== undefined ? (
        <View style={styles.priceRow}>
          <Text variant="priceLarge">{formatCurrency(startingRent)}</Text>
          <Text variant="body" tone="secondary">
            {' '}
            / month
          </Text>
        </View>
      ) : (
        <Text variant="h3">Call for pricing</Text>
      )}
      <Text variant="small" tone="secondary">
        Starting rent per bed
      </Text>
      <View style={styles.contactMeta}>
        {availableBeds > 0 ? (
          <Badge tone="success" dot label={`${availableBeds} ${availableBeds === 1 ? 'room' : 'rooms'} available`} />
        ) : (
          <Badge tone="neutral" dot label="Currently full" />
        )}
      </View>
      <Button title="Call owner" leftIcon="phone" size="lg" onPress={onCall} />
      <Button title="WhatsApp owner" leftIcon="message-circle" variant="outline" size="lg" onPress={onWhatsApp} style={styles.contactSecondary} />
      <Divider style={styles.contactDivider} />
      <View style={styles.ownerRow}>
        <Avatar name={pg.contactName} size={40} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{pg.contactName}</Text>
          <Text variant="small" tone="secondary">
            {formatPhoneDisplay(pg.contactPhone)}
          </Text>
        </View>
      </View>
    </View>
  );
}

// ─── Galleries ─────────────────────────────────────────────────────────────

function GalleryPager({ images, onOpen }: { images: PgImage[]; onOpen: (i: number) => void }) {
  const { width, isTablet } = useResponsive();
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<PgImage>>(null);
  const height = Math.round(width * (isTablet ? 0.56 : 0.78));

  if (images.length === 0) {
    return (
      <View style={[styles.galleryEmpty, { height }]}>
        <Icon name="image" size={32} color={colors.textMuted} />
        <Text variant="small" tone="muted">
          The owner hasn't added photos yet
        </Text>
      </View>
    );
  }

  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(images.length - 1, next));
    listRef.current?.scrollToIndex({ index: clamped, animated: true });
    setIndex(clamped);
  };

  return (
    <View style={{ height }}>
      <FlatList
        ref={listRef}
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(img) => img.mediaId}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) =>
          setIndex(Math.round(e.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item, index: i }) => (
          <Pressable onPress={() => onOpen(i)} accessibilityRole="imagebutton" accessibilityLabel={`Photo ${i + 1} of ${images.length}. Open full screen`}>
            <Image source={{ uri: item.url }} style={{ width, height }} contentFit="cover" transition={200} />
          </Pressable>
        )}
      />
      {images.length > 1 ? (
        <View style={styles.counter} pointerEvents="none">
          <Text variant="caption" tone="inverse">
            {index + 1} / {images.length}
          </Text>
        </View>
      ) : null}
      {Platform.OS === 'web' && images.length > 1 ? (
        <>
          {index > 0 ? (
            <IconButton icon="chevron-left" variant="floating" size={36} accessibilityLabel="Previous photo" onPress={() => go(index - 1)} style={[styles.pagerArrow, { left: space[3] }]} />
          ) : null}
          {index < images.length - 1 ? (
            <IconButton icon="chevron-right" variant="floating" size={36} accessibilityLabel="Next photo" onPress={() => go(index + 1)} style={[styles.pagerArrow, { right: space[3] }]} />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function GalleryMosaic({ images, onOpen }: { images: PgImage[]; onOpen: (i: number) => void }) {
  const thumbs = useMemo(() => images.slice(1, 5), [images]);
  if (images.length === 0) {
    return (
      <View style={[styles.galleryEmpty, styles.mosaic]}>
        <Icon name="image" size={32} color={colors.textMuted} />
        <Text variant="small" tone="muted">
          The owner hasn't added photos yet
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.mosaic, styles.mosaicRow]}>
      <MosaicTile uri={images[0].url} onPress={() => onOpen(0)} style={styles.mosaicMain} label={`Photo 1 of ${images.length}`} />
      {thumbs.length > 0 ? (
        <View style={styles.mosaicGrid}>
          {thumbs.map((img, i) => (
            <MosaicTile key={img.mediaId} uri={img.url} onPress={() => onOpen(i + 1)} style={styles.mosaicThumb} label={`Photo ${i + 2} of ${images.length}`} />
          ))}
        </View>
      ) : null}
      {images.length > 1 ? (
        <View style={styles.mosaicAll}>
          <Button title={`Show all ${images.length} photos`} variant="outline" size="sm" leftIcon="grid" fullWidth={false} onPress={() => onOpen(0)} />
        </View>
      ) : null}
    </View>
  );
}

function MosaicTile({ uri, onPress, style, label }: { uri: string; onPress: () => void; style: object; label: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel={label} style={(s) => [style, webCursor, focusRing(s as InteractionState, -3)]}>
      {(state) => (
        <Image
          source={{ uri }}
          style={[StyleSheet.absoluteFill, (state as InteractionState).hovered && { opacity: 0.9 }]}
          contentFit="cover"
          transition={200}
        />
      )}
    </Pressable>
  );
}

// ─── Loading ───────────────────────────────────────────────────────────────

function DetailSkeleton({ onBack }: { onBack: () => void }) {
  const { width, gutter, isTablet } = useResponsive();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.container} accessibilityLabel="Loading PG details">
      <Skeleton width="100%" height={Math.round(Math.min(width, layout.maxContentWidth) * (isTablet ? 0.45 : 0.78))} radius={0} />
      <View style={{ padding: gutter, gap: space[3], maxWidth: layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        <Skeleton width={120} height={22} />
        <Skeleton width="75%" height={28} />
        <Skeleton width="55%" height={16} />
        <View style={{ height: space[4] }} />
        <Skeleton height={72} radius={radius.md} />
        <Skeleton height={72} radius={radius.md} />
        <Skeleton width="90%" height={14} />
        <Skeleton width="80%" height={14} />
      </View>
      <View style={[styles.floatingBar, { top: insets.top + space[2], paddingHorizontal: gutter - space[1] }]}>
        <IconButton icon="arrow-left" variant="floating" accessibilityLabel="Go back" onPress={onBack} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
  flex: { flex: 1 },
  underline: { textDecorationLine: 'underline' },

  // Mobile
  mobileBody: { width: '100%', maxWidth: layout.maxReadableWidth + 2 * space[8], alignSelf: 'center' },
  floatingBar: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingBottom: space[2],
  },
  topBarSolid: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderStrong,
  },
  topBarTitle: { flex: 1, alignItems: 'center' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingTop: space[3],
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' },

  // Gallery
  galleryEmpty: { alignItems: 'center', justifyContent: 'center', gap: space[2], backgroundColor: colors.surfaceMuted },
  counter: {
    position: 'absolute',
    right: space[4],
    bottom: space[4],
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderRadius: radius.xs,
    backgroundColor: 'rgba(20,20,20,0.7)',
  },
  pagerArrow: { position: 'absolute', top: '50%', marginTop: -18 },
  mosaic: { height: 440, borderRadius: radius.lg, overflow: 'hidden' },
  mosaicRow: { flexDirection: 'row', gap: space[2] },
  mosaicMain: { flex: 1, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  mosaicGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  mosaicThumb: { width: '48.8%', flexGrow: 1, height: 216, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  mosaicAll: { position: 'absolute', right: space[4], bottom: space[4] },

  // Desktop
  desktopScroll: { paddingBottom: space[16] },
  desktopInner: { width: '100%', maxWidth: 1120, alignSelf: 'center' },
  desktopTopBar: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space[3], marginHorizontal: -space[3] },
  desktopColumns: { flexDirection: 'row', gap: space[16], marginTop: space[2] },
  desktopMain: { flex: 1, minWidth: 0 },
  desktopAside: { width: 360, paddingTop: space[8] },
  contactCard: {
    position: Platform.OS === 'web' ? ('sticky' as 'relative') : 'relative',
    top: space[6],
    padding: space[6],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: space[1],
    ...shadows.lg,
  },
  contactMeta: { marginTop: space[3], marginBottom: space[5] },
  contactSecondary: { marginTop: space[3] },
  contactDivider: { marginVertical: space[5] },

  // Body
  titleBlock: { paddingTop: space[6], paddingBottom: space[6], gap: space[2] },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginBottom: space[1] },
  locationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[1.5], marginTop: space[1] },
  highlights: { gap: space[5], paddingTop: space[6], paddingBottom: space[8], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderStrong },
  highlight: { flexDirection: 'row', gap: space[4], alignItems: 'flex-start' },
  section: { paddingVertical: space[8], gap: space[4] },
  sectionHead: { gap: 2 },
  description: { lineHeight: 24 },
  linkButton: { flexDirection: 'row', alignItems: 'center', gap: space[1], alignSelf: 'flex-start' },
  sectionButton: { alignSelf: 'flex-start', marginTop: space[2] },
  rooms: { gap: space[3] },
  roomsTablet: { flexDirection: 'row', flexWrap: 'wrap' },
  roomCard: {
    padding: space[4],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: space[4],
  },
  roomCardTablet: { flexBasis: '47%', flexGrow: 1 },
  roomTop: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  roomIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], flexWrap: 'wrap' },
  amenityGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space[4] },
  amenityItem: { flexDirection: 'row', alignItems: 'center', gap: space[3], width: '50%', paddingRight: space[3] },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[4],
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
  },
  locationIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownerRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  checklist: { gap: space[3] },
  checkItem: { flexDirection: 'row', gap: space[3], alignItems: 'flex-start' },
});
