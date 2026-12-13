import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadows } from '@/styles/theme';
import { Icon, type IconName } from './Icon';
import { focusRing, webCursor, type InteractionState } from './interaction';

interface IconButtonProps {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  variant?: 'plain' | 'surface' | 'floating' | 'tinted';
  size?: number;
  iconColor?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  variant = 'plain',
  size = 40,
  iconColor,
  disabled,
  style,
}: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={(state) => {
        const s = state as InteractionState;
        return [
          styles.base,
          webCursor,
          { width: size, height: size, borderRadius: radius.full },
          variant === 'surface' && styles.surface,
          variant === 'floating' && styles.floating,
          variant === 'tinted' && styles.tinted,
          (s.pressed || s.hovered) && (variant === 'floating' ? styles.floatingActive : styles.active),
          disabled && styles.disabled,
          focusRing(s),
          style,
        ];
      }}
    >
      <Icon
        name={icon}
        size={Math.round(size * 0.48)}
        color={iconColor ?? (variant === 'tinted' ? colors.primary : colors.text)}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  surface: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  floating: { backgroundColor: 'rgba(255,255,255,0.94)', ...shadows.sm },
  floatingActive: { backgroundColor: colors.white },
  tinted: { backgroundColor: colors.primarySoft },
  active: { backgroundColor: colors.surfaceMuted },
  disabled: { opacity: 0.4 },
});
