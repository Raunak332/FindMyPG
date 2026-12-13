import React, { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';
import { usersApi } from '@/api/users.api';
import { mediaApi } from '@/api/media.api';
import { getApiError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { generateIdempotencyKey } from '@/utils';
import { profileSetupSchema } from '@/utils/validation';
import { PhotoPicker } from '@/components/ui/PhotoPicker';
import { AuthLayout } from '@/components/layout/AuthLayout';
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
    setErrors({});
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
    <AuthLayout
      step={{ current: 3, total: 3 }}
      title="Tell us about yourself"
      subtitle="Just the basics to set up your account. You can change these anytime."
      footer={
        <Button
          title="Finish setup"
          size="lg"
          onPress={handleSubmit}
          loading={submitting}
          disabled={uploading}
        />
      }
    >
      <PhotoPicker
        uri={photoUri}
        uploading={uploading}
        onPick={pickPhoto}
        onRemove={() => {
          setPhotoUri(null);
          setMediaId(null);
        }}
      />
      <Input
        label="Full name"
        value={fullName}
        onChangeText={(v) => {
          setFullName(v);
          if (errors.fullName) setErrors((e) => ({ ...e, fullName: '' }));
        }}
        placeholder="As you'd like to be addressed"
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        maxLength={100}
        error={errors.fullName || undefined}
      />
      <Input
        label="Age"
        value={age}
        onChangeText={(v) => {
          if (v === '' || (/^\d+$/.test(v) && parseInt(v, 10) <= 100)) setAge(v);
          if (errors.age) setErrors((e) => ({ ...e, age: '' }));
        }}
        placeholder="16 – 100"
        keyboardType="number-pad"
        maxLength={3}
        error={errors.age || undefined}
        hint="You must be 16 or older to use FindMyPG."
      />
    </AuthLayout>
  );
}
