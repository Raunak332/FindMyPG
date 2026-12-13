import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNetworkStore } from '@/store';
import { colors, radius, shadows, space } from '@/styles/theme';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';

export function OfflineBanner() {
  const { isConnected, isInternetReachable } = useNetworkStore();
  const insets = useSafeAreaInsets();
  const offline = !isConnected || !isInternetReachable;

  if (!offline) return null;

  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + space[2] }]} accessibilityLiveRegion="polite">
      <View style={styles.banner}>
      <Icon name="wifi-off" size={14} color={colors.white} />
      <Text variant="caption" tone="inverse">
        You're offline. Showing saved results where possible.
      </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 100, elevation: 100 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.text,
    paddingVertical: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.full,
    ...shadows.md,
  },
});
