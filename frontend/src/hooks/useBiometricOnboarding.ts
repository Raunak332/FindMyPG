import React, { useEffect } from 'react';
import { Alert } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { tokenStorage } from '@/services/tokenStorage';

export function useBiometricOnboarding() {
  useEffect(() => {
    void (async () => {
      const shown = await tokenStorage.isBiometricOnboardingShown();
      if (shown) return;
      const hw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hw || !enrolled) {
        await tokenStorage.setBiometricOnboardingShown();
        return;
      }
      const enabled = await tokenStorage.isBiometricEnabled();
      if (enabled) {
        await tokenStorage.setBiometricOnboardingShown();
        return;
      }
      Alert.alert(
        'Unlock faster next time?',
        'Enable Face ID or fingerprint to reopen FindMyPG without OTP.',
        [
          {
            text: 'Not now',
            style: 'cancel',
            onPress: () => void tokenStorage.setBiometricOnboardingShown(),
          },
          {
            text: 'Enable',
            onPress: async () => {
              const result = await LocalAuthentication.authenticateAsync({
                promptMessage: 'Enable biometric unlock',
              });
              if (result.success) {
                await tokenStorage.migrateRefreshToBiometric();
                await tokenStorage.setBiometricEnabled(true);
              }
              await tokenStorage.setBiometricOnboardingShown();
            },
          },
        ],
      );
    })();
  }, []);
}
