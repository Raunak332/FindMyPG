import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { colors, typography, type TypographyVariant } from '@/styles/theme';

type TextTone = 'default' | 'secondary' | 'muted' | 'primary' | 'inverse' | 'danger' | 'success' | 'warning';

const toneColor: Record<TextTone, string> = {
  default: colors.text,
  secondary: colors.textSecondary,
  muted: colors.textMuted,
  primary: colors.primary,
  inverse: colors.textInverse,
  danger: colors.danger,
  success: colors.success,
  warning: colors.warning,
};

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: TextTone;
  align?: TextStyle['textAlign'];
}

/** The only text primitive screens should use: enforces the type scale and colour tones. */
export function Text({ variant = 'body', tone = 'default', align, style, ...props }: TextProps) {
  return (
    <RNText
      style={[typography[variant], { color: toneColor[tone] }, align ? { textAlign: align } : null, style]}
      {...props}
    />
  );
}
