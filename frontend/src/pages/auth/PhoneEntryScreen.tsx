import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '@/components/ui/Button';
import { PhoneInput } from '@/components/ui/PhoneInput';
import { Text } from '@/components/ui/Text';
import { focusRing, webCursor, type InteractionState } from '@/components/ui/interaction';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { phoneSchema } from '@/utils/validation';
import { space } from '@/styles/theme';
import type { AuthStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'PhoneEntry'>;

export function PhoneEntryScreen({ navigation, route }: Props) {
  const { intent, phone: initialPhone } = route.params;
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [error, setError] = useState<string>();
  const isSignup = intent === 'SIGNUP';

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
    <AuthLayout
      onBack={() => navigation.goBack()}
      step={{ current: 1, total: isSignup ? 3 : 2 }}
      title={isSignup ? 'Create your account' : 'Welcome back'}
      subtitle={
        isSignup
          ? 'Start with your mobile number. No passwords to remember.'
          : 'Log in with the mobile number you signed up with.'
      }
      footer={
        <>
          <Button title="Continue" size="lg" onPress={handleContinue} disabled={phone.length !== 10} />
          <View style={styles.switchRow}>
            <Text variant="small" tone="secondary">
              {isSignup ? 'Already have an account?' : 'New to FindMyPG?'}
            </Text>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => navigation.replace('PhoneEntry', { intent: isSignup ? 'LOGIN' : 'SIGNUP', phone })}
              style={(s) => [webCursor, focusRing(s as InteractionState)]}
            >
              <Text variant="smallStrong" tone="primary">
                {isSignup ? 'Log in' : 'Create an account'}
              </Text>
            </Pressable>
          </View>
        </>
      }
    >
      <PhoneInput
        value={phone}
        onChange={(v) => {
          setPhone(v);
          if (error) setError(undefined);
        }}
        error={error}
        autoFocus
        onSubmitEditing={handleContinue}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', justifyContent: 'center', gap: space[1], paddingVertical: space[1] },
});
