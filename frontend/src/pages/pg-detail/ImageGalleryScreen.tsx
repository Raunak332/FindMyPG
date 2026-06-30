import React, { useState } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '@/styles/theme';
import type { BrowseStackParamList } from '@/navigation/types';

const { width, height } = Dimensions.get('window');

type Props = NativeStackScreenProps<BrowseStackParamList, 'ImageGallery'>;

export function ImageGalleryScreen({ navigation, route }: Props) {
  const { images, initialIndex } = route.params;
  const [index, setIndex] = useState(initialIndex);

  return (
    <SafeAreaView style={styles.container}>
      <Pressable style={styles.close} onPress={() => navigation.goBack()}>
        <Text style={styles.closeText}>✕</Text>
      </Pressable>
      <Image source={{ uri: images[index]?.url }} style={styles.image} contentFit="contain" />
      {images.length > 1 && (
        <View style={styles.controls}>
          <Pressable
            onPress={() => setIndex((i) => (i - 1 + images.length) % images.length)}
            style={styles.navBtn}
          >
            <Text style={styles.navText}>‹</Text>
          </Pressable>
          <Text style={styles.counter}>
            {index + 1} / {images.length}
          </Text>
          <Pressable
            onPress={() => setIndex((i) => (i + 1) % images.length)}
            style={styles.navBtn}
          >
            <Text style={styles.navText}>›</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.black },
  close: { position: 'absolute', top: 56, right: 16, zIndex: 10, padding: 8 },
  closeText: { color: colors.white, fontSize: 24 },
  image: { width, height: height * 0.7, alignSelf: 'center', marginTop: 80 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24, marginTop: 24 },
  navBtn: { padding: 12 },
  navText: { color: colors.white, fontSize: 32 },
  counter: { color: colors.white, fontSize: 16 },
});
