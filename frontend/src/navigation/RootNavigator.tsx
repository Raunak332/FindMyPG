import React, { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Linking from 'expo-linking';
import { SplashScreen } from '@/pages/shared/SplashScreen';
import { BiometricLockScreen } from '@/pages/shared/BiometricLockScreen';
import { AuthNavigator } from './AuthNavigator';
import { ProfileSetupNavigator } from './ProfileSetupNavigator';
import { MainTabNavigator } from './MainTabNavigator';
import { setAuthHandlers } from '@/api/client';
import { tokenStorage } from '@/services/tokenStorage';
import { useDeepLinkStore } from '@/store';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const linking = {
  prefixes: [Linking.createURL('/'), 'findmypg://', 'https://findmypg.com'],
  config: {
    screens: {
      Main: {
        screens: {
          BrowseTab: { screens: { PgDetail: 'pg/:pgId' } },
          SearchTab: { screens: { SearchHome: 'search' } },
        },
      },
      Auth: { screens: { Welcome: 'login' } },
    },
  },
};

export function RootNavigator() {
  const backgroundAt = useRef<number | null>(null);

  useEffect(() => {
    setAuthHandlers({
      onProfileIncomplete: () => {
        if (navigationRef.isReady()) {
          navigationRef.reset({ index: 0, routes: [{ name: 'ProfileSetup' }] });
        }
      },
      onSessionExpired: () => {
        if (navigationRef.isReady()) {
          navigationRef.reset({ index: 0, routes: [{ name: 'Auth', params: { screen: 'Welcome' } }] });
        }
      },
      onTokenReuse: () => {
        if (navigationRef.isReady()) {
          navigationRef.reset({ index: 0, routes: [{ name: 'Auth', params: { screen: 'Welcome' } }] });
        }
      },
    });
  }, []);

  useEffect(() => {
    const handleUrl = async (url: string | null) => {
      if (!url) return;
      const parsed = Linking.parse(url);
      const path = parsed.path ?? '';
      const capturedAt = new Date().toISOString();
      if (path.startsWith('pg/') || path.match(/^pg\//)) {
        const pgId = path.replace(/^pg\//, '');
        const link = { route: 'PgDetail', params: { pgId }, capturedAt };
        await tokenStorage.setPendingDeepLink(link);
        useDeepLinkStore.getState().setPending(link);
      } else if (path === 'search' || path.startsWith('search')) {
        const cityId = parsed.queryParams?.cityId;
        const link = {
          route: 'Search',
          params: { cityId: String(cityId ?? '') },
          capturedAt,
        };
        await tokenStorage.setPendingDeepLink(link);
        useDeepLinkStore.getState().setPending(link);
      } else if (path === 'login' || path === 'signup') {
        if (navigationRef.isReady()) {
          navigationRef.reset({
            index: 0,
            routes: [{ name: 'Auth', params: { screen: 'Welcome' } }],
          });
        }
      }
    };
    void Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener('url', ({ url }) => void handleUrl(url));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const onAppState = async (state: AppStateStatus) => {
      if (state === 'background') {
        backgroundAt.current = Date.now();
      }
      if (state === 'active' && backgroundAt.current) {
        const elapsed = Date.now() - backgroundAt.current;
        backgroundAt.current = null;
        const biometric = await tokenStorage.isBiometricEnabled();
        if (biometric && elapsed > 60_000 && navigationRef.isReady()) {
          const state = navigationRef.getRootState();
          const routeName = state?.routes[state.index]?.name;
          if (routeName === 'Main') {
            navigationRef.navigate('BiometricLock');
          }
        }
      }
    };
    const sub = AppState.addEventListener('change', onAppState);
    return () => sub.remove();
  }, []);

  return (
    <NavigationContainer ref={navigationRef} linking={linking}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="BiometricLock" component={BiometricLockScreen} />
        <Stack.Screen name="Auth" component={AuthNavigator} />
        <Stack.Screen name="ProfileSetup" component={ProfileSetupNavigator} />
        <Stack.Screen name="Main" component={MainTabNavigator} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
