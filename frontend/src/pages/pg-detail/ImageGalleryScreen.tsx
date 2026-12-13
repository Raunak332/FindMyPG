import React, { useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLightStatusBar } from '@/hooks/useStatusBarStyle';
import { Image } from 'expo-image';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { colors, space } from '@/styles/theme';
import type { BrowseStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<BrowseStackParamList, 'ImageGallery'>;

/** Full-screen, swipeable photo viewer. */
export function ImageGalleryScreen({ navigation, route }: Props) {
  useLightStatusBar();
  const { images, initialIndex } = route.params;
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(initialIndex);
  const listRef = useRef<FlatList<(typeof images)[number]>>(null);

  const go = (next: number) => {
    const i = Math.max(0, Math.min(images.length - 1, next));
    listRef.current?.scrollToIndex({ index: i, animated: true });
    setIndex(i);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <IconButton icon="x" iconColor={colors.white} accessibilityLabel="Close gallery" onPress={() => navigation.goBack()} />
        <Text variant="smallStrong" tone="inverse">
          {index + 1} / {images.length}
        </Text>
        <View style={styles.spacer} />
      </View>

      <FlatList
        ref={listRef}
        data={images}
        horizontal
        pagingEnabled
        initialScrollIndex={initialIndex}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(img) => img.mediaId}
        onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) =>
          setIndex(Math.round(e.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item, index: i }) => (
          <View style={{ width, flex: 1 }}>
            <Image
              source={{ uri: item.url }}
              style={styles.image}
              contentFit="contain"
              transition={150}
              accessibilityLabel={`Photo ${i + 1} of ${images.length}`}
            />
          </View>
        )}
      />

      {images.length > 1 && Platform.OS === 'web' ? (
        <View style={styles.controls}>
          <IconButton icon="chevron-left" iconColor={colors.white} accessibilityLabel="Previous photo" onPress={() => go(index - 1)} disabled={index === 0} style={styles.navBtn} />
          <IconButton icon="chevron-right" iconColor={colors.white} accessibilityLabel="Next photo" onPress={() => go(index + 1)} disabled={index === images.length - 1} style={styles.navBtn} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0B0B' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[2],
    height: 56,
  },
  spacer: { width: 40 },
  image: { flex: 1, width: '100%' },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: space[6], paddingVertical: space[4] },
  navBtn: { backgroundColor: 'rgba(255,255,255,0.12)' },
});
