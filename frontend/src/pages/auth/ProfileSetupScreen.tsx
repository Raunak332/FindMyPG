import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';
import { usersApi } from '@/api/users.api';
import { mediaApi } from '@/api/media.api';
import { getApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { generateIdempotencyKey } from '@/utils';
import { profileSetupSchema } from '@/utils/validation';
import { colors, spacing, typography } from '@/styles/theme';
import type { ProfileStackParamList } from '@/navigation/types';
import type { RootStackParamList } from '@/navigation/types';
import type { NavigationProp } from '@react-navigation/native';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileSetup'>;

export function ProfileSetupScreen({ navigation }: Props) {
  const rootNav = navigation.getParent<NavigationProp<RootStackParamList>>();
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPhotoUri(asset.uri);
      setUploading(true);
      try {
        const key = generateIdempotencyKey();
        const fileName = asset.fileName ?? 'profile.jpg';
        const mime = asset.mimeType ?? 'image/jpeg';
        const { data } = await mediaApi.upload(asset.uri, fileName, mime, key);
        setMediaId(data.mediaId);
      } catch (err) {
        const apiErr = getApiError(err);
        Toast.show({ type: 'error', text1: apiErr?.message ?? 'Upload failed' });
        setPhotoUri(null);
      } finally {
        setUploading(false);
      }
    }
  };

  const handleSubmit = async () => {
    const parsed = profileSetupSchema.safeParse({
      fullName: fullName.trim(),
      age: parseInt(age, 10),
    });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.errors.forEach((e) => {
        if (e.path[0]) fieldErrors[String(e.path[0])] = e.message;
      });
      setErrors(fieldErrors);
      return;
    }
    setSubmitting(true);
    try {
      await usersApi.createUser({
        fullName: parsed.data.fullName,
        age: parsed.data.age,
        profilePhotoMediaId: mediaId,
      });
      await usersApi.getMe();
      rootNav?.reset({ index: 0, routes: [{ name: 'Main' }] });
    } catch (err) {
      const apiErr = getApiError(err);
      if (apiErr?.code === 'PROFILE_ALREADY_EXISTS') {
        rootNav?.reset({ index: 0, routes: [{ name: 'Main' }] });
      } else {
        Toast.show({ type: 'error', text1: apiErr?.message ?? 'Failed to create profile' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Complete your profile</Text>
        <Text style={styles.subtitle}>Help us know you better</Text>

        <Pressable onPress={pickPhoto} style={styles.avatarBtn} accessibilityLabel="Add profile photo">
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.cameraIcon}>📷</Text>
            </View>
          )}
          {uploading && <ActivityIndicator style={styles.uploadOverlay} color={colors.primary} />}
        </Pressable>

        <Input
          label="Full Name"
          value={fullName}
          onChangeText={setFullName}
          placeholder="Enter your full name"
          error={errors.fullName}
        />
        <Input
          label="Age"
          value={age}
          onChangeText={(v) => {
            if (v === '' || (/^\d+$/.test(v) && parseInt(v, 10) <= 100)) setAge(v);
          }}
          placeholder="Enter your age (16-100)"
          keyboardType="number-pad"
          error={errors.age}
        />

        <Button title="Continue" onPress={handleSubmit} loading={submitting} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  content: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.xl },
  title: { ...typography.title, color: colors.text, marginBottom: 8 },
  subtitle: { ...typography.body, color: colors.textSecondary, marginBottom: spacing.xl },
  avatarBtn: { alignSelf: 'center', marginBottom: spacing.xl },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarPlaceholder: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.border,
  },
  cameraIcon: { fontSize: 32 },
  uploadOverlay: { position: 'absolute', alignSelf: 'center', top: 36 },
});
