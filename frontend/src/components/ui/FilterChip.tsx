import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { colors, radius, space } from '@/styles/theme';
import { Text } from './Text';
import { Icon } from './Icon';
import { focusRing, webCursor, type InteractionState } from './interaction';

interface FilterChipProps {
  label: string;
  onRemove: () => void;
}

/** An applied filter that can be removed in one tap. */
export function FilterChip({ label, onRemove }: FilterChipProps) {
  return (
    <Pressable
      onPress={onRemove}
      accessibilityRole="button"
      accessibilityLabel={`Remove ${label} filter`}
      style={(state) => {
        const s = state as InteractionState;
        return [styles.chip, webCursor, (s.hovered || s.pressed) && styles.active, focusRing(s)];
      }}
    >
      <Text variant="caption" style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      <Icon name="x" size={14} color={colors.primaryDeep} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    height: 30,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryTint,
    paddingLeft: space[3],
    paddingRight: space[2],
    borderRadius: radius.full,
  },
  active: { backgroundColor: colors.primaryTint },
  label: { color: colors.primaryDeep },
});
