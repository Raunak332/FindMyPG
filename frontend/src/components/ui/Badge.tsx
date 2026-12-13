import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, space } from '@/styles/theme';
import { Text } from './Text';

type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral' | 'brand' | 'overlay';

const tones: Record<BadgeTone, { bg: string; fg: string; dot: string }> = {
  success: { bg: colors.successSoft, fg: colors.success, dot: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning, dot: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger, dot: colors.danger },
  neutral: { bg: colors.surfaceMuted, fg: colors.textSecondary, dot: colors.textMuted },
  brand: { bg: colors.primarySoft, fg: colors.primaryDeep, dot: colors.primary },
  overlay: { bg: 'rgba(255,255,255,0.95)', fg: colors.text, dot: colors.success },
};

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  dotColor?: string;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, tone = 'neutral', dot, dotColor, style }: BadgeProps) {
  const t = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }, style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: dotColor ?? t.dot }]} /> : null}
      <Text variant="caption" style={{ color: t.fg }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[1.5],
    height: 24,
    paddingHorizontal: space[2],
    borderRadius: radius.xs,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
