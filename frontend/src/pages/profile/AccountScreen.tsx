import React, { useEffect, useState } from 'react';
import Toast from 'react-native-toast-message';
import { Alert, Linking, ScrollView, StyleSheet, Switch, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { usersApi } from '@/api/users.api';
import { authApi } from '@/api/auth.api';
import { getApiError } from '@/api/client';
import { tokenStorage } from '@/services/tokenStorage';
import { useAuthStore } from '@/store';
import { QUERY_KEYS } from '@/constants/query';
import { Text } from '@/components/ui/Text';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListRow';
import { Skeleton } from '@/components/ui/Skeleton';
import { ScreenContainer, ScreenHeader } from '@/components/layout/ScreenContainer';
import { formatPhoneDisplay } from '@/utils';
import { colors, layout, radius, space, useResponsive } from '@/styles/theme';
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

  const { gutter } = useResponsive();
  const { data: profile, isLoading: profileLoading } = useQuery({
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
    <ScreenContainer backgroundColor={colors.surfaceSubtle}>
      <ScreenHeader title="Profile" large />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingHorizontal: gutter }]}>
        <View style={styles.inner}>
          <View style={styles.profileCard}>
            {profileLoading ? (
              <View style={styles.profileRow}>
                <Skeleton width={64} height={64} radius={32} />
                <View style={styles.flexGap}>
                  <Skeleton width="60%" height={18} />
                  <Skeleton width="40%" height={14} />
                </View>
              </View>
            ) : (
              <View style={styles.profileRow}>
                <Avatar name={profile?.fullName} uri={profile?.profilePhotoUrl} size={64} />
                <View style={styles.flexGap}>
                  <Text variant="h2" numberOfLines={1}>
                    {profile?.fullName ?? 'Your profile'}
                  </Text>
                  <Text variant="small" tone="secondary">
                    {[phone ? formatPhoneDisplay(phone.startsWith('+') ? phone : `+91${phone}`) : null, profile?.age ? `${profile.age} yrs` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              </View>
            )}
            <Button
              title="Edit profile"
              variant="outline"
              leftIcon="edit-2"
              size="sm"
              onPress={() => navigation.navigate('EditProfile')}
              style={styles.editBtn}
            />
          </View>

          <ListGroup title="Security">
            {biometricAvailable ? (
              <ListRow
                icon="smartphone"
                title="Biometric unlock"
                subtitle="Open the app with fingerprint or face"
                trailing={
                  <Switch
                    value={biometricEnabled}
                    onValueChange={toggleBiometric}
                    trackColor={{ true: colors.primary, false: colors.borderStrong }}
                    thumbColor={colors.white}
                    accessibilityLabel="Biometric unlock"
                  />
                }
              />
            ) : null}
            <ListRow
              icon="monitor"
              title="Devices & sessions"
              subtitle="See where you're logged in"
              onPress={() => navigation.navigate('Sessions')}
            />
          </ListGroup>

          <ListGroup title="About">
            <ListRow icon="shield" title="Privacy Policy" external onPress={() => void Linking.openURL('https://findmypg.com/privacy')} />
            <ListRow icon="file-text" title="Terms of Service" external onPress={() => void Linking.openURL('https://findmypg.com/terms')} />
          </ListGroup>

          <ListGroup>
            <ListRow icon="log-out" title="Log out" onPress={handleLogout} />
          </ListGroup>

          <View style={styles.danger}>
            <Text variant="h3">Delete account</Text>
            <Text variant="small" tone="secondary">
              Permanently removes your profile, photo and sessions on all devices. This can't be undone.
            </Text>
            <Button
              title={deleting ? 'Deleting…' : 'Delete account'}
              variant="destructive"
              size="sm"
              fullWidth={false}
              loading={deleting}
              onPress={handleDeleteAccount}
              accessibilityLabel="Delete account"
              style={styles.deleteBtn}
            />
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingTop: space[2], paddingBottom: space[12] },
  inner: { width: '100%', maxWidth: layout.maxReadableWidth, alignSelf: 'center', gap: space[6] },
  profileCard: {
    padding: space[5],
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: space[4],
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  flexGap: { flex: 1, gap: space[1] },
  editBtn: { alignSelf: 'stretch' },
  danger: {
    padding: space[5],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: space[1],
  },
  deleteBtn: { alignSelf: 'flex-start', marginTop: space[3] },
});
