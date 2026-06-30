import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '@/components/ui/Button';
import { colors, spacing, typography } from '@/styles/theme';
import type { AuthStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

export function WelcomeScreen({ navigation }: Props) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.logo}>
          <Text style={styles.logoIcon}>🏠</Text>
        </View>
        <Text style={styles.brand}>FindMyPG</Text>
        <Text style={styles.headline}>Find your PG near college or work</Text>
        <View style={styles.buttons}>
          <Button
            title="Sign Up"
            onPress={() => navigation.navigate('PhoneEntry', { intent: 'SIGNUP' })}
          />
          <Button
            title="Log In"
            variant="secondary"
            onPress={() => navigation.navigate('PhoneEntry', { intent: 'LOGIN' })}
            style={styles.loginBtn}
          />
        </View>
      </View>
      <View style={styles.footer}>
        <Text style={styles.footerLink} onPress={() => Linking.openURL('https://findmypg.com/privacy')}>
          Privacy Policy
        </Text>
        <Text style={styles.dot}>•</Text>
        <Text style={styles.footerLink} onPress={() => Linking.openURL('https://findmypg.com/terms')}>
          Terms of Service
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  logo: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  logoIcon: { fontSize: 36 },
  brand: { fontSize: 28, fontWeight: '600', color: colors.primary, marginBottom: spacing.lg },
  headline: {
    ...typography.title,
    textAlign: 'center',
    color: colors.text,
    marginBottom: spacing.xl,
    maxWidth: 320,
  },
  buttons: { width: '100%', maxWidth: 360, gap: 12 },
  loginBtn: { marginTop: 12 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 16, padding: spacing.lg },
  footerLink: { fontSize: 14, color: colors.textSecondary },
  dot: { color: colors.textSecondary },
});
