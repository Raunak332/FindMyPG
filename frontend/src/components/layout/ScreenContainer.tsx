import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, layout, space, useResponsive } from '@/styles/theme';
import { Text } from '@/components/ui/Text';
import { IconButton } from '@/components/ui/IconButton';

interface ScreenContainerProps {
  children: React.ReactNode;
  backgroundColor?: string;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
}

/** Root wrapper for every screen: safe areas + consistent background. */
export function ScreenContainer({
  children,
  backgroundColor = colors.background,
  edges = ['top'],
  style,
}: ScreenContainerProps) {
  return (
    <SafeAreaView edges={edges} style={[styles.container, { backgroundColor }, style]}>
      {children}
    </SafeAreaView>
  );
}

/** Centres content and caps its width on tablet/desktop, with responsive gutters. */
export function Constrained({
  children,
  maxWidth = layout.maxContentWidth,
  style,
}: {
  children: React.ReactNode;
  maxWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { gutter } = useResponsive();
  return <View style={[styles.constrained, { maxWidth, paddingHorizontal: gutter }, style]}>{children}</View>;
}

interface ScreenHeaderProps {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  /** Large left-aligned title (tab roots) vs compact centred title (pushed screens). */
  large?: boolean;
  bordered?: boolean;
}

export function ScreenHeader({ title, subtitle, onBack, right, large, bordered }: ScreenHeaderProps) {
  const { gutter } = useResponsive();

  if (large) {
    return (
      <View style={[styles.large, { paddingHorizontal: gutter }, bordered && styles.bordered]}>
        <View style={styles.largeInner}>
          <View style={styles.flex}>
            {title ? (
              <Text variant="h1" accessibilityRole="header">
                {title}
              </Text>
            ) : null}
            {subtitle ? (
              <Text variant="small" tone="secondary" style={styles.subtitle}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {right}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.compact, { paddingHorizontal: gutter - space[2] }, bordered && styles.bordered]}>
      <View style={styles.side}>
        {onBack ? <IconButton icon="arrow-left" onPress={onBack} accessibilityLabel="Go back" /> : null}
      </View>
      <View style={styles.center}>
        {title ? (
          <Text variant="h3" numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
      </View>
      <View style={[styles.side, styles.sideRight]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  constrained: { width: '100%', alignSelf: 'center' },
  large: { paddingTop: space[3], paddingBottom: space[3] },
  largeInner: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    gap: space[3],
  },
  subtitle: { marginTop: 2 },
  compact: { flexDirection: 'row', alignItems: 'center', height: 56 },
  bordered: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  side: { width: 56, flexDirection: 'row' },
  sideRight: { justifyContent: 'flex-end' },
  center: { flex: 1, alignItems: 'center' },
});
