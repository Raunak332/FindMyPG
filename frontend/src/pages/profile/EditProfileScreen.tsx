import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { usersApi } from '@/api/users.api';
import { mediaApi } from '@/api/media.api';
import { getApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuthStore } from '@/store';
import { QUERY_KEYS } from '@/constants/query';
import { generateIdempotencyKey } from '@/utils';
import { editProfileSchema } from '@/utils/validation';
import { colors, spacing, typography } from '@/styles/theme';
import type { AccountStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<AccountStackParamList, 'EditProfile'>;

export function EditProfileScreen({ navigation }: Props) {
  const userId = useAuthStore((s) => s.userId);
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [mediaId, setMediaId] = useState<string | null | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { isLoading } = useQuery({
    queryKey: QUERY_KEYS.usersMe,
    queryFn: async () => {
      const { data } = await usersApi.getMe();
      setFullName(data.fullName);
      setAge(String(data.age));
      setPhotoUri(data.profilePhotoUrl ?? null);
      return data;
    },
  });

  const mutation = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('Not authenticated');
      const parsed = editProfileSchema.safeParse({ fullName: fullName.trim(), age: parseInt(age, 10) });
      if (!parsed.success) throw parsed.error;
      const body: { fullName: string; age: number; profilePhotoMediaId?: string | null } = {
        fullName: parsed.data.fullName,
        age: parsed.data.age,
      };
      if (mediaId !== undefined) body.profilePhotoMediaId = mediaId;
      return usersApi.updateUser(userId, body);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.usersMe });
      Toast.show({ type: 'success', text1: 'Profile updated' });
      navigation.goBack();
    },
    onError: (err) => {
      Toast.show({ type: 'error', text1: getApiError(err)?.message ?? 'Update failed' });
    },
  });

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
        const { data } = await mediaApi.upload(
          asset.uri,
          asset.fileName ?? 'profile.jpg',
          asset.mimeType ?? 'image/jpeg',
          generateIdempotencyKey(),
        );
        setMediaId(data.mediaId);
      } catch (err) {
        Toast.show({ type: 'error', text1: getApiError(err)?.message ?? 'Upload failed' });
      } finally {
        setUploading(false);
      }
    }
  };

  const clearPhoto = () => {
    setPhotoUri(null);
    setMediaId(null);
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()}>
          <Text style={styles.back}>←</Text>
        </Pressable>
        <Text style={styles.title}>Edit Profile</Text>
        <View style={{ width: 24 }} />
      </View>
      <View style={styles.content}>
        <Pressable onPress={pickPhoto} style={styles.avatarBtn}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text>📷</Text>
            </View>
          )}
          {uploading && <ActivityIndicator style={styles.overlay} />}
        </Pressable>
        {photoUri && (
          <Pressable onPress={clearPhoto}>
            <Text style={styles.removePhoto}>Remove photo</Text>
          </Pressable>
        )}
        <Input label="Full Name" value={fullName} onChangeText={setFullName} error={errors.fullName} />
        <Input label="Age" value={age} onChangeText={setAge} keyboardType="number-pad" error={errors.age} />
        <Button title="Save" onPress={() => mutation.mutate()} loading={mutation.isPending} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  back: { fontSize: 24 },
  title: { ...typography.title, fontSize: 18 },
  content: { padding: spacing.lg },
  avatarBtn: { alignSelf: 'center', marginBottom: spacing.sm },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarPlaceholder: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.surfaceVariant, alignItems: 'center', justifyContent: 'center' },
  overlay: { position: 'absolute', top: 36, alignSelf: 'center' },
  removePhoto: { color: colors.error, textAlign: 'center', marginBottom: spacing.md },
});
