import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { tokenStorage } from '@/services/tokenStorage';
import { env } from '@/constants/env';
import { Button } from '@/components/ui/Button';
import { colors, spacing, typography } from '@/styles/theme';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'BiometricLock'>;

export function BiometricLockScreen({ navigation }: Props) {
  const [failCount, setFailCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const goToOtp = async () => {
    const phone = await tokenStorage.getPhone();
    navigation.replace('Auth', {
      screen: 'PhoneEntry',
      params: { intent: 'LOGIN', phone: phone ?? undefined },
    });
  };

  const authenticate = async () => {
    setLoading(true);
    try {
      if (env.biometricMock) {
        navigation.replace('Splash');
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock FindMyPG',
        cancelLabel: 'Use OTP instead',
      });
      if (result.success) {
        navigation.replace('Splash');
      } else {
        const next = failCount + 1;
        setFailCount(next);
        if (next >= 3) {
          void goToOtp();
        }
      }
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    void authenticate();
  }, []);

  return (
    <SafeAreaView style={styles.container} accessibilityLabel="Biometric unlock required">
      <View style={styles.content}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>FindMyPG</Text>
        </View>
        <Text style={styles.title}>Unlock FindMyPG</Text>
        <Text style={styles.subtitle}>Use your biometric to continue</Text>
        <Button title="Unlock" onPress={authenticate} loading={loading} style={styles.button} />
        <Button
          title="Use OTP instead"
          variant="text"
          onPress={() => void goToOtp()}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  logo: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  logoText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  title: { ...typography.title, color: colors.text, marginBottom: 8 },
  subtitle: { ...typography.body, color: colors.textSecondary, marginBottom: spacing.xl },
  button: { marginBottom: spacing.md },
});
