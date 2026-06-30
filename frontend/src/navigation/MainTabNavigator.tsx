import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BrowseNavigator } from './BrowseNavigator';
import { SearchNavigator } from './SearchNavigator';
import { AccountNavigator } from './AccountNavigator';
import { useBiometricOnboarding } from '@/hooks/useBiometricOnboarding';
import { usePendingDeepLink } from '@/hooks/usePendingDeepLink';
import { colors } from '@/styles/theme';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  const icons: Record<string, string> = { Browse: '🏠', Search: '🔍', Account: '👤' };
  return (
    <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{icons[label] ?? '•'}</Text>
  );
}

export function MainTabNavigator() {
  useBiometricOnboarding();
  usePendingDeepLink();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: styles.tabBar,
        tabBarIcon: ({ focused }) => <TabIcon label={route.name === 'BrowseTab' ? 'Browse' : route.name === 'SearchTab' ? 'Search' : 'Account'} focused={focused} />,
        tabBarLabel: route.name === 'BrowseTab' ? 'Browse' : route.name === 'SearchTab' ? 'Search' : 'Account',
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
    borderTopWidth: 1,
    borderTopColor: colors.border,
    height: 64,
    paddingBottom: 8,
    paddingTop: 8,
  },
});
