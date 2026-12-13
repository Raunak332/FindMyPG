import React, { useEffect, useState } from 'react';
import Toast from 'react-native-toast-message';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as LocalAuthentication from 'expo-local-authentication';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { usersApi } from '@/api/users.api';
import { authApi } from '@/api/auth.api';
import { getApiError } from '@/api/client';
import { tokenStorage } from '@/services/tokenStorage';
import { useAuthStore } from '@/store';
import { QUERY_KEYS } from '@/constants/query';
import { colors, spacing, typography } from '@/styles/theme';
import type { AccountStackParamList } from '@/navigation/types';
import type { RootStackParamList } from '@/navigation/types';
import type { NavigationProp } from '@react-navigation/native';

type Props = NativeStackScreenProps<AccountStackParamList, 'AccountHome'>;

export function AccountScreen({ navigation }: Props) {
  const rootNav = navigation.getParent()?.getParent<NavigationProp<RootStackParamList>>();
  const queryClient = useQueryClient();
  const phone = useAuthStore((s) => s.phone);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data: profile } = useQuery({
    queryKey: QUERY_KEYS.usersMe,
    queryFn: async () => (await usersApi.getMe()).data,
  });

  useEffect(() => {
    void (async () => {
      const enabled = await tokenStorage.isBiometricEnabled();
      setBiometricEnabled(enabled);
      const hw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      setBiometricAvailable(hw && enrolled);
    })();
  }, []);

  const toggleBiometric = async (value: boolean) => {
    if (value) {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Enable biometric unlock',
      });
      if (!result.success) return;
      await tokenStorage.migrateRefreshToBiometric();
      await tokenStorage.setBiometricEnabled(true);
      setBiometricEnabled(true);
    } else {
      Alert.alert('Disable biometric unlock?', 'You will need OTP to sign in.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disable',
          style: 'destructive',
          onPress: async () => {
            await tokenStorage.migrateRefreshFromBiometric();
            await tokenStorage.setBiometricEnabled(false);
            setBiometricEnabled(false);
          },
        },
      ]);
    }
  };

  const resetToWelcome = async () => {
    await tokenStorage.clearAll();
    useAuthStore.getState().clearAuth();
    queryClient.clear();
    rootNav?.reset({ index: 0, routes: [{ name: 'Auth', params: { screen: 'Welcome' } }] });
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await authApi.deleteAccount();
      await resetToWelcome();
      Toast.show({ type: 'success', text1: 'Your account has been deleted' });
    } catch (err) {
      const apiErr = getApiError(err);
      Toast.show({
        type: 'error',
        text1: 'Could not delete account',
        text2: apiErr?.message ?? 'Please try again.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete account?',
      'This permanently deletes your profile, photo and sessions on all devices. It cannot be undone. You can sign up again later with the same number as a new account.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void deleteAccount() },
      ],
    );
  };

  const handleLogout = () => {
    Alert.alert('Log out?', 'You will need to sign in again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          try {
            if (phone) await authApi.logout(phone);
          } catch {
            // proceed with local logout
          }
          await resetToWelcome();
        },
      },
    ]);
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Account</Text>
      </View>

      <View style={styles.profileCard}>
        {profile?.profilePhotoUrl ? (
          <Image source={{ uri: profile.profilePhotoUrl }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarIcon}>👤</Text>
          </View>
        )}
        <View style={styles.profileInfo}>
          <Text style={styles.name}>{profile?.fullName ?? '—'}</Text>
          <Text style={styles.age}>{profile?.age ? `${profile.age} years` : ''}</Text>
        </View>
        <Pressable style={styles.editBtn} onPress={() => navigation.navigate('EditProfile')}>
          <Text style={styles.editBtnText}>Edit Profile</Text>
        </Pressable>
      </View>

      <View style={styles.section}>
        {biometricAvailable && (
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Biometric Unlock</Text>
              <Text style={styles.rowSubtitle}>Use fingerprint or face ID</Text>
            </View>
            <Switch value={biometricEnabled} onValueChange={toggleBiometric} trackColor={{ true: colors.primary }} />
          </View>
        )}
        <Pressable style={styles.row} onPress={() => navigation.navigate('Sessions')}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Active Sessions</Text>
            <Text style={styles.rowSubtitle}>Manage your devices</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
        <Pressable style={styles.row} onPress={() => Linking.openURL('https://findmypg.com/privacy')}>
          <Text style={styles.rowTitle}>Privacy Policy</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
        <Pressable style={styles.row} onPress={() => Linking.openURL('https://findmypg.com/terms')}>
          <Text style={styles.rowTitle}>Terms of Service</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </View>

      <Pressable style={styles.logoutBtn} onPress={handleLogout}>
        <Text style={styles.logoutText}>Log Out</Text>
      </Pressable>

      <Pressable
        style={styles.deleteBtn}
        onPress={handleDeleteAccount}
        disabled={deleting}
        accessibilityRole="button"
        accessibilityLabel="Delete account"
      >
        <Text style={styles.deleteText}>{deleting ? 'Deleting…' : 'Delete Account'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { backgroundColor: colors.white, padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTitle: { ...typography.title, color: colors.text },
  profileCard: { backgroundColor: colors.white, padding: spacing.md, marginTop: spacing.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  avatar: { width: 80, height: 80, borderRadius: 40, alignSelf: 'center' },
  avatarPlaceholder: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.surfaceVariant, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  avatarIcon: { fontSize: 36 },
  profileInfo: { alignItems: 'center', marginTop: spacing.md },
  name: { fontSize: 20, fontWeight: '600', color: colors.text },
  age: { color: colors.textSecondary, marginTop: 4 },
  editBtn: { marginTop: spacing.md, backgroundColor: colors.surfaceVariant, padding: 12, borderRadius: 10, alignItems: 'center' },
  editBtnText: { color: colors.text, fontWeight: '500' },
  section: { backgroundColor: colors.white, marginTop: spacing.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 16, color: colors.text },
  rowSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  chevron: { fontSize: 20, color: colors.textMuted },
  logoutBtn: { margin: spacing.md, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.error, padding: 14, borderRadius: 10, alignItems: 'center' },
  logoutText: { color: colors.error, fontWeight: '600' },
  deleteBtn: { marginHorizontal: spacing.md, marginBottom: spacing.xl, padding: 14, alignItems: 'center' },
  deleteText: { color: colors.error, fontSize: 14 },
});
