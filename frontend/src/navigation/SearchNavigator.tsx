import React from 'react';
import { colors } from '@/styles/theme';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SearchScreen } from '@/pages/search/SearchScreen';
import { PGDetailScreen } from '@/pages/pg-detail/PGDetailScreen';
import { ImageGalleryScreen } from '@/pages/pg-detail/ImageGalleryScreen';
import type { SearchStackParamList } from './types';

const Stack = createNativeStackNavigator<SearchStackParamList>();

export function SearchNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="SearchHome" component={SearchScreen} />
      <Stack.Screen name="PgDetail" component={PGDetailScreen} />
      <Stack.Screen
        name="ImageGallery"
        component={ImageGalleryScreen}
        options={{ presentation: 'fullScreenModal' }}
      />
    </Stack.Navigator>
  );
}
