import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, space } from '@/styles/theme';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { focusRing, webCursor, type InteractionState } from './interaction';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** Shows a trailing chevron, for chips that open a picker. */
  dropdown?: boolean;
  /** Small count badge, e.g. number of active filters. */
  count?: number;
  size?: 'sm' | 'md';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Selectable pill used for filters, quick toggles and option groups. */
export function Chip({ label, selected, onPress, icon, dropdown, count, size = 'md', disabled, style }: ChipProps) {
  const fg = selected ? colors.onPrimary : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled }}
      accessibilityLabel={count ? `${label}, ${count} selected` : label}
      style={(state) => {
        const s = state as InteractionState;
        return [
          styles.base,
          webCursor,
          size === 'sm' ? styles.sm : styles.md,
          selected ? styles.selected : styles.idle,
          !selected && (s.hovered || s.pressed) && styles.idleActive,
          selected && (s.hovered || s.pressed) && styles.selectedActive,
          disabled && styles.disabled,
          focusRing(s),
          style,
        ];
      }}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 14 : 16} color={fg} /> : null}
      <Text variant={size === 'sm' ? 'caption' : 'smallStrong'} style={{ color: fg }} numberOfLines={1}>
        {label}
      </Text>
      {count ? (
        <View style={[styles.count, selected && styles.countSelected]}>
          <Text variant="caption" style={{ color: selected ? colors.primary : colors.onPrimary, fontSize: 11 }}>
            {count}
          </Text>
        </View>
      ) : null}
      {dropdown ? <Icon name="chevron-down" size={14} color={fg} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1.5],
    borderRadius: radius.full,
    borderWidth: 1,
  },
  md: { height: 38, paddingHorizontal: space[4] },
  sm: { height: 30, paddingHorizontal: space[3] },
  idle: { backgroundColor: colors.surface, borderColor: colors.borderStrong },
  idleActive: { borderColor: colors.text, backgroundColor: colors.surfaceSubtle },
  selected: { backgroundColor: colors.primaryDeep, borderColor: colors.primaryDeep },
  selectedActive: { backgroundColor: colors.primaryPressed },
  disabled: { opacity: 0.4 },
  count: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countSelected: { backgroundColor: colors.white },
});
