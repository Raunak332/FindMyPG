import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@expo/ui/community/bottom-sheet';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import Toast from 'react-native-toast-message';
import { RootNavigator } from '@/navigation/RootNavigator';
import { OfflineBanner } from '@/components/layout/OfflineBanner';
import { useNetworkStore } from '@/store';
import { StyleSheet } from 'react-native';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, refetchOnReconnect: true },
  },
});

function NetworkListener() {
  const setNetwork = useNetworkStore((s) => s.setNetwork);
  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      setNetwork(state.isConnected ?? false, state.isInternetReachable ?? false);
    });
    return () => unsub();
  }, [setNetwork]);
  return null;
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <BottomSheetModalProvider>
            <NetworkListener />
            <OfflineBanner />
            <RootNavigator />
            <StatusBar style="auto" />
            <Toast />
          </BottomSheetModalProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
