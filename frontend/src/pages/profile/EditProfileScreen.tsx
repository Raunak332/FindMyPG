import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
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
import { PhotoPicker } from '@/components/ui/PhotoPicker';
import { Skeleton } from '@/components/ui/Skeleton';
import { ScreenContainer, ScreenHeader } from '@/components/layout/ScreenContainer';
import { layout, space, useResponsive } from '@/styles/theme';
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
  const { gutter } = useResponsive();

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

  const save = () => {
    const parsed = editProfileSchema.safeParse({ fullName: fullName.trim(), age: parseInt(age, 10) });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.errors.forEach((e) => {
        if (e.path[0]) fieldErrors[String(e.path[0])] = e.message;
      });
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    mutation.mutate();
  };

  return (
    <ScreenContainer>
      <ScreenHeader title="Edit profile" onBack={() => navigation.goBack()} bordered />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: gutter }]} keyboardShouldPersistTaps="handled">
          <View style={styles.inner}>
            {isLoading ? (
              <View style={styles.loading}>
                <Skeleton width={88} height={88} radius={44} />
                <Skeleton height={52} />
                <Skeleton height={52} />
              </View>
            ) : (
              <>
                <PhotoPicker uri={photoUri} uploading={uploading} onPick={pickPhoto} onRemove={clearPhoto} />
                <Input
                  label="Full name"
                  value={fullName}
                  onChangeText={(v) => {
                    setFullName(v);
                    if (errors.fullName) setErrors((e) => ({ ...e, fullName: '' }));
                  }}
                  autoCapitalize="words"
                  maxLength={100}
                  error={errors.fullName || undefined}
                />
                <Input
                  label="Age"
                  value={age}
                  onChangeText={(v) => {
                    if (v === '' || /^\d+$/.test(v)) setAge(v);
                    if (errors.age) setErrors((e) => ({ ...e, age: '' }));
                  }}
                  keyboardType="number-pad"
                  maxLength={3}
                  error={errors.age || undefined}
                />
                <Button title="Save changes" size="lg" onPress={save} loading={mutation.isPending} disabled={uploading} />
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: space[6], paddingBottom: space[12] },
  inner: { width: '100%', maxWidth: layout.maxFormWidth, alignSelf: 'center' },
  loading: { gap: space[5] },
});
