import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, fontFamily } from '@/styles/theme';
import { Text } from './Text';

interface AvatarProps {
  name?: string | null;
  uri?: string | null;
  size?: number;
}

export function initialsOf(name?: string | null): string {
  if (!name) return '';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Photo avatar with an initials fallback. */
export function Avatar({ name, uri, size = 48 }: AvatarProps) {
  const dim = { width: size, height: size, borderRadius: size / 2 };
  if (uri) {
    return <Image source={{ uri }} style={[dim, styles.image]} contentFit="cover" transition={150} />;
  }
  return (
    <View style={[dim, styles.fallback]}>
      <Text style={{ fontFamily: fontFamily.bold, fontSize: size * 0.38, color: colors.primaryDeep }}>
        {initialsOf(name) || '·'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: colors.surfaceMuted },
  fallback: { backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
});
