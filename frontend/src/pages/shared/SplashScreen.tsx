import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { BrandMark } from '@/components/layout/BrandMark';
import { useLightStatusBar } from '@/hooks/useStatusBarStyle';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { tokenStorage } from '@/services/tokenStorage';
import { usersApi } from '@/api/users.api';
import { useAuthStore } from '@/store';
import { getRoleFromToken, scheduleProactiveRefresh } from '@/api/client';
import { colors } from '@/styles/theme';
import type { RootStackParamList } from '@/navigation/types';
import axios from 'axios';
import { env } from '@/constants/env';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

export function SplashScreen({ navigation }: Props) {
  useLightStatusBar();
  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      try {
        const biometricEnabled = await tokenStorage.isBiometricEnabled();
        const refreshToken = await tokenStorage.getRefreshToken(biometricEnabled);

        if (!refreshToken) {
          if (mounted) navigation.replace('Auth', { screen: 'Welcome' });
          return;
        }

        if (biometricEnabled) {
          if (mounted) navigation.replace('BiometricLock');
          return;
        }

        await continueBootstrap(mounted);
      } catch {
        await tokenStorage.clearAll();
        if (mounted) navigation.replace('Auth', { screen: 'Welcome' });
      }
    }

    async function continueBootstrap(isMounted: boolean) {
      const accessToken = await tokenStorage.getAccessToken();
      const expiresAt = await tokenStorage.getExpiresAt();
      const phone = await tokenStorage.getPhone();
      const sessionId = await tokenStorage.getSessionId();
      const userId = await tokenStorage.getUserId();

      let token = accessToken;
      if (!token || !expiresAt || Date.now() >= expiresAt) {
        const biometric = await tokenStorage.isBiometricEnabled();
        const refresh = await tokenStorage.getRefreshToken(biometric);
        if (!refresh) {
          if (isMounted) navigation.replace('Auth', { screen: 'Welcome' });
          return;
        }
        const { data } = await axios.post(`${env.apiUrl}/v1/auth/refresh`, {
          refreshToken: refresh,
        });
        await tokenStorage.setTokens({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          sessionId: data.sessionId,
          expiresIn: data.expiresIn,
          biometricProtected: await tokenStorage.isBiometricEnabled(),
          userId: userId ?? undefined,
          phone: phone ?? undefined,
        });
        token = data.accessToken;
        scheduleProactiveRefresh(data.expiresIn);
      }

      if (token) {
        useAuthStore.getState().setAuth({
          accessToken: token,
          userId: userId ?? undefined,
          role: getRoleFromToken(token),
          phone: phone ?? undefined,
          sessionId: sessionId ?? undefined,
        });
      }

      try {
        await usersApi.getMe();
        if (isMounted) navigation.replace('Main', { screen: 'BrowseTab', params: { screen: 'BrowseList' } });
      } catch (err: unknown) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          if (isMounted) navigation.replace('ProfileSetup', { screen: 'ProfileSetup' });
        } else {
          if (isMounted) navigation.replace('Auth', { screen: 'Welcome' });
        }
      }
    }

    void bootstrap();
    return () => {
      mounted = false;
    };
  }, [navigation]);

  return (
    <SafeAreaView style={styles.container} accessibilityLabel="FindMyPG loading">
      <BrandMark size={56} variant="light" />
      <ActivityIndicator color="rgba(255,255,255,0.7)" style={styles.loader} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primaryDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loader: { position: 'absolute', bottom: 64 },
});
