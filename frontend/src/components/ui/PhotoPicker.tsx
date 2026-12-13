import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, radius, space } from '@/styles/theme';
import { Text } from './Text';
import { Icon } from './Icon';
import { focusRing, webCursor, type InteractionState } from './interaction';

interface PhotoPickerProps {
  uri: string | null;
  uploading?: boolean;
  onPick: () => void;
  onRemove?: () => void;
  name?: string;
}

/** Circular profile photo picker with an edit badge, upload spinner and optional remove action. */
export function PhotoPicker({ uri, uploading, onPick, onRemove }: PhotoPickerProps) {
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onPick}
        disabled={uploading}
        accessibilityRole="button"
        accessibilityLabel={uri ? 'Change profile photo' : 'Add profile photo'}
        style={(s) => [styles.avatarBtn, webCursor, focusRing(s as InteractionState)]}
      >
        {uri ? (
          <Image source={{ uri }} style={styles.avatar} contentFit="cover" transition={150} />
        ) : (
          <View style={[styles.avatar, styles.placeholder]}>
            <Icon name="user" size={36} color={colors.textMuted} />
          </View>
        )}
        {uploading ? (
          <View style={[styles.avatar, styles.overlay]}>
            <ActivityIndicator color={colors.white} />
          </View>
        ) : null}
        <View style={styles.badge}>
          <Icon name="camera" size={14} color={colors.white} />
        </View>
      </Pressable>
      <View style={styles.text}>
        <Text variant="bodyStrong">{uri ? 'Profile photo' : 'Add a photo'}</Text>
        <Text variant="small" tone="secondary">
          {uploading ? 'Uploading…' : 'Optional. JPG or PNG.'}
        </Text>
        <View style={styles.actions}>
          <Pressable onPress={onPick} disabled={uploading} accessibilityRole="button" hitSlop={6} style={(s) => [webCursor, focusRing(s as InteractionState)]}>
            <Text variant="smallStrong" tone="primary">
              {uri ? 'Change' : 'Choose photo'}
            </Text>
          </Pressable>
          {uri && onRemove ? (
            <Pressable onPress={onRemove} disabled={uploading} accessibilityRole="button" hitSlop={6} style={(s) => [webCursor, focusRing(s as InteractionState)]}>
              <Text variant="smallStrong" tone="danger">
                Remove
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const SIZE = 88;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[4], marginBottom: space[8] },
  avatarBtn: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  avatar: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  placeholder: {
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  overlay: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', gap: space[4], marginTop: space[2] },
});
