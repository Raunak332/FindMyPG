import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BottomSheetModal, BottomSheetView, type BottomSheetMethods } from '@expo/ui/community/bottom-sheet';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { focusRing, webCursor, type InteractionState } from '@/components/ui/interaction';
import { PG_SORT_OPTIONS } from '@/constants/query';
import { colors, radius, space } from '@/styles/theme';

interface SortSheetProps {
  sheetRef: React.RefObject<BottomSheetMethods | null>;
  value: string;
  onChange: (sort: string) => void;
}

export function SortSheet({ sheetRef, value, onChange }: SortSheetProps) {
  return (
    <BottomSheetModal ref={sheetRef} enablePanDownToClose>
      <BottomSheetView style={styles.content}>
        <Text variant="h2" style={styles.title}>
          Sort by
        </Text>
        {PG_SORT_OPTIONS.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => {
                onChange(o.value);
                sheetRef.current?.dismiss();
              }}
              style={(state) => {
                const s = state as InteractionState;
                return [styles.row, webCursor, (s.hovered || s.pressed) && styles.rowActive, focusRing(s, -2)];
              }}
            >
              <Text variant={selected ? 'bodyStrong' : 'body'} style={styles.flex}>
                {o.label}
              </Text>
              <View style={[styles.radio, selected && styles.radioOn]}>
                {selected ? <Icon name="check" size={14} color={colors.white} /> : null}
              </View>
            </Pressable>
          );
        })}
      </BottomSheetView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space[5], paddingTop: space[5], paddingBottom: space[8], backgroundColor: colors.surface },
  title: { marginBottom: space[2] },
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: space[2],
    marginHorizontal: -space[2],
    borderRadius: radius.sm,
  },
  rowActive: { backgroundColor: colors.surfaceSubtle },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
