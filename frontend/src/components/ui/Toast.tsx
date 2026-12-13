import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { ToastConfig, ToastConfigParams } from 'react-native-toast-message';
import { colors, radius, shadows, space } from '@/styles/theme';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';

function ToastCard({ text1, text2, icon, iconColor }: ToastConfigParams<unknown> & { icon: IconName; iconColor: string }) {
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Icon name={icon} size={18} color={iconColor} />
      <View style={styles.text}>
        {text1 ? (
          <Text variant="smallStrong" tone="inverse">
            {text1}
          </Text>
        ) : null}
        {text2 ? (
          <Text variant="small" style={styles.sub}>
            {text2}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Dark, compact toasts that match the app's typography. */
export const toastConfig: ToastConfig = {
  success: (p) => <ToastCard {...p} icon="check-circle" iconColor="#7BD3A8" />,
  error: (p) => <ToastCard {...p} icon="alert-circle" iconColor="#FF8A80" />,
  info: (p) => <ToastCard {...p} icon="info" iconColor={colors.white} />,
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    width: '92%',
    maxWidth: 420,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    backgroundColor: colors.text,
    borderRadius: radius.md,
    ...shadows.lg,
  },
  text: { flex: 1, gap: 2 },
  sub: { color: 'rgba(255,255,255,0.75)' },
});
