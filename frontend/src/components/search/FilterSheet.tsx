import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { BottomSheetModal, BottomSheetScrollView, type BottomSheetMethods } from '@expo/ui/community/bottom-sheet';
import { Text } from '@/components/ui/Text';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Divider } from '@/components/ui/Divider';
import { amenityIcon } from '@/components/pg/amenities';
import { displayCityName } from '@/hooks/useCities';
import { colors, space } from '@/styles/theme';
import { BUDGET_PRESETS } from './budget';
import type { Amenity, City, RoomType, SearchFilters } from '@/types';

const ROOM_TYPES: { value: RoomType; label: string }[] = [
  { value: 'SINGLE', label: 'Single' },
  { value: 'DOUBLE', label: 'Double sharing' },
  { value: 'TRIPLE', label: 'Triple sharing' },
];

const MAX_AMENITIES = 10;

interface FilterSheetProps {
  sheetRef: React.RefObject<BottomSheetMethods | null>;
  /** Currently applied filters; the sheet edits a draft copy of these. */
  applied: SearchFilters;
  /** Bumped by the parent each time the sheet is opened, to re-sync the draft. */
  openId: number;
  cities?: City[];
  amenities?: Amenity[];
  onApply: (filters: SearchFilters) => void;
}

function parseRent(v: string): number | undefined {
  const n = parseInt(v.replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : undefined;
}

export function FilterSheet({ sheetRef, applied, openId, cities, amenities, onApply }: FilterSheetProps) {
  const [draft, setDraft] = useState<SearchFilters>(applied);
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');

  useEffect(() => {
    setDraft(applied);
    setMinText(applied.minRent !== undefined ? String(applied.minRent) : '');
    setMaxText(applied.maxRent !== undefined ? String(applied.maxRent) : '');
    // Only re-sync when the sheet is (re)opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  const minRent = parseRent(minText);
  const maxRent = parseRent(maxText);
  const budgetError =
    minRent !== undefined && maxRent !== undefined && minRent > maxRent
      ? 'Minimum rent should be less than the maximum.'
      : undefined;

  const setBudget = (min?: number, max?: number) => {
    setMinText(min !== undefined ? String(min) : '');
    setMaxText(max !== undefined ? String(max) : '');
  };

  const toggleAmenity = (id: number) =>
    setDraft((f) => {
      const current = f.amenityIds ?? [];
      if (current.includes(id)) return { ...f, amenityIds: current.filter((x) => x !== id) };
      if (current.length >= MAX_AMENITIES) return f;
      return { ...f, amenityIds: [...current, id] };
    });

  const reset = () => {
    setDraft({});
    setBudget(undefined, undefined);
  };

  const apply = () => {
    if (budgetError) return;
    onApply({
      ...draft,
      minRent,
      maxRent,
      amenityIds: draft.amenityIds?.length ? draft.amenityIds : undefined,
    });
    sheetRef.current?.dismiss();
  };

  return (
    <BottomSheetModal ref={sheetRef} snapPoints={['90%']} enablePanDownToClose>
      <BottomSheetScrollView
        style={styles.sheet}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text variant="h2">Filters</Text>
          <Button title="Reset" variant="text" size="sm" fullWidth={false} onPress={reset} />
        </View>

        <Section title="City">
          <View style={styles.wrap}>
            <Chip label="All cities" selected={draft.cityId === undefined} onPress={() => setDraft((f) => ({ ...f, cityId: undefined }))} />
            {cities?.map((c) => (
              <Chip
                key={c.cityId}
                label={displayCityName(c.name)}
                selected={draft.cityId === c.cityId}
                onPress={() => setDraft((f) => ({ ...f, cityId: c.cityId }))}
              />
            ))}
          </View>
        </Section>

        <Divider />

        <Section title="Monthly budget" subtitle="Starting rent per bed">
          <View style={styles.wrap}>
            {BUDGET_PRESETS.map((p) => (
              <Chip
                key={p.label}
                label={p.label}
                selected={minRent === p.min && maxRent === p.max}
                onPress={() =>
                  minRent === p.min && maxRent === p.max ? setBudget(undefined, undefined) : setBudget(p.min, p.max)
                }
              />
            ))}
          </View>
          <View style={styles.budgetInputs}>
            <Input
              label="Min"
              prefix="₹"
              value={minText}
              onChangeText={(t) => setMinText(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              placeholder="No min"
              containerStyle={styles.flex}
            />
            <Input
              label="Max"
              prefix="₹"
              value={maxText}
              onChangeText={(t) => setMaxText(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              placeholder="No max"
              containerStyle={styles.flex}
            />
          </View>
          {budgetError ? (
            <Text variant="small" tone="danger" style={styles.budgetError}>
              {budgetError}
            </Text>
          ) : null}
        </Section>

        <Divider />

        <Section title="Room type">
          <View style={styles.wrap}>
            {ROOM_TYPES.map((rt) => (
              <Chip
                key={rt.value}
                label={rt.label}
                selected={draft.roomType === rt.value}
                onPress={() => setDraft((f) => ({ ...f, roomType: f.roomType === rt.value ? undefined : rt.value }))}
              />
            ))}
          </View>
        </Section>

        <Divider />

        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text variant="h3">Available rooms only</Text>
            <Text variant="small" tone="secondary">
              Hide PGs that are currently full
            </Text>
          </View>
          <Switch
            value={draft.availability === 'AVAILABLE'}
            onValueChange={(v) => setDraft((f) => ({ ...f, availability: v ? 'AVAILABLE' : undefined }))}
            trackColor={{ true: colors.primary, false: colors.borderStrong }}
            thumbColor={colors.white}
            accessibilityLabel="Available rooms only"
          />
        </View>

        <Divider />

        {amenities && amenities.length > 0 ? (
          <Section title="Amenities" subtitle="Show PGs that have all of these">
            <View style={styles.wrap}>
              {amenities.map((a) => (
                <Chip
                  key={a.amenityId}
                  label={a.name}
                  icon={amenityIcon(a.slug)}
                  selected={!!draft.amenityIds?.includes(a.amenityId)}
                  onPress={() => toggleAmenity(a.amenityId)}
                />
              ))}
            </View>
          </Section>
        ) : null}

        <View style={styles.footer}>
          <Button title="Show results" onPress={apply} disabled={!!budgetError} size="lg" />
        </View>
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="h3">{title}</Text>
        {subtitle ? (
          <Text variant="small" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface },
  content: { paddingHorizontal: space[5], paddingBottom: space[10] },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space[5],
    paddingBottom: space[2],
  },
  flex: { flex: 1 },
  section: { paddingVertical: space[5], gap: space[3] },
  sectionHead: { gap: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  budgetInputs: { flexDirection: 'row', gap: space[3], marginTop: space[2] },
  budgetError: { marginTop: -space[3] },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingVertical: space[5] },
  footer: { paddingTop: space[4] },
});
