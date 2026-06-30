import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNetworkStore } from '@/store';
import { colors } from '@/styles/theme';

export function OfflineBanner() {
  const { isConnected, isInternetReachable } = useNetworkStore();
  const offline = !isConnected || !isInternetReachable;

  if (!offline) return null;

  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <Text style={styles.text}>You are offline. Some features may be unavailable.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.warningLight,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  text: { color: colors.warning, fontSize: 13, textAlign: 'center' },
});
