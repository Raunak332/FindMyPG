import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radius, space } from '@/styles/theme';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { focusRing, webCursor, type InteractionState } from './interaction';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'text' | 'destructive' | 'inverse';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<PressableProps, 'style'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: IconName;
  rightIcon?: IconName;
  style?: StyleProp<ViewStyle>;
}

const palette: Record<ButtonVariant, { bg: string; bgActive: string; fg: string; border?: string }> = {
  primary: { bg: colors.primary, bgActive: colors.primaryPressed, fg: colors.onPrimary },
  secondary: { bg: colors.surfaceMuted, bgActive: colors.border, fg: colors.text },
  outline: { bg: colors.surface, bgActive: colors.surfaceSubtle, fg: colors.text, border: colors.borderStrong },
  ghost: { bg: 'transparent', bgActive: colors.surfaceMuted, fg: colors.text },
  text: { bg: 'transparent', bgActive: colors.primarySoft, fg: colors.primary },
  destructive: { bg: colors.surface, bgActive: colors.dangerSoft, fg: colors.danger, border: colors.danger },
  inverse: { bg: colors.white, bgActive: colors.surfaceMuted, fg: colors.primaryDeep },
};

const heights: Record<ButtonSize, number> = { sm: 36, md: 48, lg: 54 };

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = true,
  leftIcon,
  rightIcon,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const isDisabled = !!disabled || loading;
  const p = palette[variant];
  const textVariant = size === 'sm' ? 'smallStrong' : 'bodyStrong';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityLabel={title}
      disabled={isDisabled}
      style={(state) => {
        const s = state as InteractionState;
        return [
          styles.base,
          webCursor,
          {
            height: heights[size],
            paddingHorizontal: size === 'sm' ? space[3] : space[5],
            backgroundColor: s.pressed || s.hovered ? p.bgActive : p.bg,
            borderColor: p.border ?? 'transparent',
            borderWidth: p.border ? 1 : 0,
          },
          fullWidth && styles.fullWidth,
          isDisabled && !loading && styles.disabled,
          s.pressed && !isDisabled && styles.pressed,
          focusRing(s),
          style,
        ];
      }}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <View style={styles.row}>
          {leftIcon ? <Icon name={leftIcon} size={size === 'sm' ? 16 : 18} color={p.fg} /> : null}
          <Text variant={textVariant} style={{ color: p.fg }} numberOfLines={1}>
            {title}
          </Text>
          {rightIcon ? <Icon name={rightIcon} size={size === 'sm' ? 16 : 18} color={p.fg} /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  fullWidth: { alignSelf: 'stretch' },
  disabled: { opacity: 0.4 },
  pressed: { transform: [{ scale: 0.985 }] },
});
