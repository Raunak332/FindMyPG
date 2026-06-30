import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '@/components/ui/Button';
import { PhoneInput } from '@/components/ui/PhoneInput';
import { phoneSchema } from '@/utils/validation';
import { colors, spacing, typography } from '@/styles/theme';
import type { AuthStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'PhoneEntry'>;

export function PhoneEntryScreen({ navigation, route }: Props) {
  const { intent, phone: initialPhone } = route.params;
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [error, setError] = useState<string>();

  const handleContinue = () => {
    const result = phoneSchema.safeParse(phone);
    if (!result.success) {
      setError(result.error.errors[0]?.message);
      return;
    }
    setError(undefined);
    navigation.navigate('OtpVerify', { intent, phone });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Text style={styles.back}>←</Text>
        </Pressable>
      </View>
      <View style={styles.content}>
        <Text style={styles.title}>Enter your mobile number</Text>
        <Text style={styles.subtitle}>We'll send you an OTP to verify your number</Text>
        <PhoneInput value={phone} onChange={setPhone} error={error} />
        <Button title="Continue" onPress={handleContinue} disabled={phone.length !== 10} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  header: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  back: { fontSize: 24, color: colors.text },
  content: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  title: { ...typography.title, color: colors.text, marginBottom: 8 },
  subtitle: { ...typography.body, color: colors.textSecondary, marginBottom: spacing.xl },
});
