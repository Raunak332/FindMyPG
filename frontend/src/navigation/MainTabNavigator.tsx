import React from 'react';
import { StyleSheet } from 'react-native';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BrowseNavigator } from './BrowseNavigator';
import { SearchNavigator } from './SearchNavigator';
import { AccountNavigator } from './AccountNavigator';
import { useBiometricOnboarding } from '@/hooks/useBiometricOnboarding';
import { usePendingDeepLink } from '@/hooks/usePendingDeepLink';
import { Icon, type IconName } from '@/components/ui/Icon';
import { colors, fontFamily, useResponsive } from '@/styles/theme';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

const IMMERSIVE_ROUTES = new Set(['PgDetail', 'ImageGallery']);

const TABS: Record<keyof MainTabParamList, { label: string; icon: IconName }> = {
  BrowseTab: { label: 'Explore', icon: 'compass' },
  SearchTab: { label: 'Search', icon: 'search' },
  AccountTab: { label: 'Profile', icon: 'user' },
};

export function MainTabNavigator() {
  useBiometricOnboarding();
  usePendingDeepLink();
  const insets = useSafeAreaInsets();
  const { isDesktop } = useResponsive();
  // Phones/tablets: bottom tab bar. Desktop: a slim left navigation rail.
  const tabBarStyle = isDesktop
    ? styles.rail
    : [styles.tabBar, { height: 62 + Math.max(insets.bottom, 4), paddingBottom: Math.max(insets.bottom, 4) }];

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarPosition: isDesktop ? 'left' : 'bottom',
        tabBarVariant: isDesktop ? 'material' : 'uikit',
        tabBarLabelPosition: 'below-icon',
        tabBarActiveBackgroundColor: isDesktop ? colors.primarySoft : undefined,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        // Listing details and the photo viewer are immersive: they carry their own bottom actions.
        tabBarStyle: IMMERSIVE_ROUTES.has(getFocusedRouteNameFromRoute(route) ?? '') ? { display: 'none' as const } : tabBarStyle,
        tabBarLabelStyle: styles.label,
        tabBarIcon: ({ color }) => <Icon name={TABS[route.name].icon} size={22} color={color} />,
        tabBarLabel: TABS[route.name].label,
        tabBarAccessibilityLabel: TABS[route.name].label,
      })}
    >
      <Tab.Screen name="BrowseTab" component={BrowseNavigator} />
      <Tab.Screen name="SearchTab" component={SearchNavigator} />
      <Tab.Screen name="AccountTab" component={AccountNavigator} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
    paddingTop: 2,
  },
  rail: {
    width: 96,
    backgroundColor: colors.surface,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.borderStrong,
    paddingTop: 16,
  },
  label: { fontFamily: fontFamily.semibold, fontSize: 11, lineHeight: 14 },
});
