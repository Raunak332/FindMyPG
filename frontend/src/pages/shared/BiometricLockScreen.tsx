import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { BrandMark } from '@/components/layout/BrandMark';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { tokenStorage } from '@/services/tokenStorage';
import { env } from '@/constants/env';
import { Button } from '@/components/ui/Button';
import { colors, radius, space } from '@/styles/theme';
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
        <View style={styles.lock}>
          <Icon name="lock" size={28} color={colors.primary} />
        </View>
        <Text variant="h1" align="center">
          FindMyPG is locked
        </Text>
        <Text variant="body" tone="secondary" align="center" style={styles.subtitle}>
          Use your fingerprint or face to continue where you left off.
        </Text>
        <View style={styles.actions}>
          <Button title="Unlock" leftIcon="unlock" size="lg" onPress={authenticate} loading={loading} />
          <Button title="Log in with OTP instead" variant="ghost" onPress={() => void goToOtp()} />
        </View>
        {failCount > 0 ? (
          <Text variant="small" tone="danger" align="center">
            Couldn't verify. {3 - failCount} {3 - failCount === 1 ? 'try' : 'tries'} left before OTP login.
          </Text>
        ) : null}
      </View>
      <View style={styles.footer}>
        <BrandMark size={24} withWordmark />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6], gap: space[2] },
  lock: {
    width: 72,
    height: 72,
    borderRadius: radius.xl,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space[4],
  },
  subtitle: { maxWidth: 320 },
  actions: { width: '100%', maxWidth: 360, gap: space[2], marginTop: space[8], marginBottom: space[3] },
  footer: { alignItems: 'center', paddingBottom: space[6] },
});
