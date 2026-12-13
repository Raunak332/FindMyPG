import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, layout, space, useResponsive } from '@/styles/theme';
import { Text } from '@/components/ui/Text';
import { IconButton } from '@/components/ui/IconButton';
import { BrandMark } from './BrandMark';

interface AuthLayoutProps {
  title: string;
  subtitle?: React.ReactNode;
  onBack?: () => void;
  /** Optional step indicator, e.g. { current: 1, total: 3 }. */
  step?: { current: number; total: number };
  children: React.ReactNode;
  /** Primary action(s), pinned to the bottom on phones. */
  footer?: React.ReactNode;
}

/**
 * Shared frame for sign-up/log-in/onboarding steps so they read as one flow:
 * same header, same title treatment, same pinned primary action.
 */
export function AuthLayout({ title, subtitle, onBack, step, children, footer }: AuthLayoutProps) {
  const { isTablet } = useResponsive();

  return (
    <SafeAreaView style={[styles.root, isTablet && styles.rootTablet]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.frame, isTablet && styles.frameTablet]}>
          <View style={styles.header}>
            {onBack ? (
              <IconButton icon="arrow-left" accessibilityLabel="Go back" onPress={onBack} style={styles.back} />
            ) : (
              <BrandMark size={28} withWordmark />
            )}
            {step ? (
              <View style={styles.steps} accessibilityLabel={`Step ${step.current} of ${step.total}`}>
                {Array.from({ length: step.total }, (_, i) => (
                  <View key={i} style={[styles.stepDot, i < step.current && styles.stepDotOn]} />
                ))}
              </View>
            ) : null}
          </View>

          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text variant="h1" accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? (
              typeof subtitle === 'string' ? (
                <Text variant="body" tone="secondary" style={styles.subtitle}>
                  {subtitle}
                </Text>
              ) : (
                <View style={styles.subtitle}>{subtitle}</View>
              )
            ) : null}
            <View style={styles.body}>{children}</View>
          </ScrollView>

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  rootTablet: { backgroundColor: colors.surfaceSubtle },
  flex: { flex: 1 },
  frame: { flex: 1, width: '100%', maxWidth: layout.maxFormWidth + 2 * space[6], alignSelf: 'center' },
  frameTablet: {
    flex: 0,
    marginVertical: space[12],
    paddingVertical: space[4],
    minHeight: 560,
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[6],
  },
  back: { marginLeft: -space[2] },
  steps: { flexDirection: 'row', gap: space[1.5] },
  stepDot: { width: 18, height: 4, borderRadius: 2, backgroundColor: colors.border },
  stepDotOn: { backgroundColor: colors.primary },
  scroll: { paddingHorizontal: space[6], paddingTop: space[4], paddingBottom: space[6], flexGrow: 1 },
  subtitle: { marginTop: space[2] },
  body: { marginTop: space[8] },
  footer: { paddingHorizontal: space[6], paddingTop: space[3], paddingBottom: space[4], gap: space[3] },
});
