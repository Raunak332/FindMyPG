import React from 'react';
import { colors } from '@/styles/theme';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BrowseScreen } from '@/pages/browse/BrowseScreen';
import { PGDetailScreen } from '@/pages/pg-detail/PGDetailScreen';
import { ImageGalleryScreen } from '@/pages/pg-detail/ImageGalleryScreen';
import type { BrowseStackParamList } from './types';

const Stack = createNativeStackNavigator<BrowseStackParamList>();

export function BrowseNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="BrowseList" component={BrowseScreen} />
      <Stack.Screen name="PgDetail" component={PGDetailScreen} />
      <Stack.Screen
        name="ImageGallery"
        component={ImageGalleryScreen}
        options={{ presentation: 'fullScreenModal' }}
      />
    </Stack.Navigator>
  );
}
