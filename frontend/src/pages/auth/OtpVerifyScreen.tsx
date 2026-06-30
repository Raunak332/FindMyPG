import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';
import { authApi } from '@/api/auth.api';
import { getApiError, getRoleFromToken, scheduleProactiveRefresh } from '@/api/client';
import { usersApi } from '@/api/users.api';
import { Button } from '@/components/ui/Button';
import { OTPInput } from '@/components/ui/OTPInput';
import { TurnstileWebView } from '@/components/ui/TurnstileWebView';
import { tokenStorage } from '@/services/tokenStorage';
import { useAuthStore } from '@/store';
import { maskPhone } from '@/utils';
import { colors, spacing, typography } from '@/styles/theme';
import type { AuthStackParamList } from '@/navigation/types';
import type { RootStackParamList } from '@/navigation/types';
import type { NavigationProp } from '@react-navigation/native';

type Props = NativeStackScreenProps<AuthStackParamList, 'OtpVerify'>;

export function OtpVerifyScreen({ navigation, route }: Props) {
  const { intent, phone } = route.params;
  const rootNav = navigation.getParent<NavigationProp<RootStackParamList>>();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [timer, setTimer] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string>();
  const [turnstileKey, setTurnstileKey] = useState(0);

  useEffect(() => {
    if (timer <= 0) return;
    const id = setInterval(() => setTimer((t) => t - 1), 1000);
    return () => clearInterval(id);
  }, [timer]);

  const sendOtp = async () => {
    if (!captchaToken) {
      setError('Please complete CAPTCHA');
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      const { data } = await authApi.sendOtp({ phoneNumber: phone, intent, captchaToken });
      setOtpSent(true);
      setTimer(30);
      Toast.show({ type: 'success', text1: data.message || 'OTP sent' });
    } catch (err) {
      const apiErr = getApiError(err);
      if (apiErr?.code === 'SMS_TEMPORARILY_UNAVAILABLE' || apiErr?.status === 503) {
        setTurnstileKey((k) => k + 1);
        setCaptchaToken(null);
        Alert.alert('Service unavailable', 'Please try again with a new CAPTCHA.');
      } else {
        setError(apiErr?.message ?? 'Failed to send OTP');
      }
    } finally {
      setSending(false);
    }
  };

  const verifyOtp = async () => {
    const code = otp.join('');
    if (code.length !== 6) return;
    setVerifying(true);
    setError(undefined);
    try {
      const { data } = await authApi.verifyOtp({ phoneNumber: phone, otp: code, intent });
      const biometric = await tokenStorage.isBiometricEnabled();
      await tokenStorage.setTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        sessionId: data.sessionId,
        expiresIn: data.expiresIn,
        phone,
        biometricProtected: biometric,
      });
      scheduleProactiveRefresh(data.expiresIn);
      useAuthStore.getState().setAuth({
        accessToken: data.accessToken,
        role: getRoleFromToken(data.accessToken),
        phone,
        sessionId: data.sessionId,
      });

      if (intent === 'SIGNUP' && data.profileComplete === false) {
        rootNav?.reset({ index: 0, routes: [{ name: 'ProfileSetup' }] });
        return;
      }

      try {
        await usersApi.getMe();
        rootNav?.reset({ index: 0, routes: [{ name: 'Main' }] });
      } catch (meErr: unknown) {
        const status = (meErr as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          rootNav?.reset({ index: 0, routes: [{ name: 'ProfileSetup' }] });
        } else {
          throw meErr;
        }
      }
    } catch (err) {
      const apiErr = getApiError(err);
      if (apiErr?.code === 'PHONE_ALREADY_REGISTERED') {
        Alert.alert('Phone registered', 'This number is already registered. Please log in.', [
          { text: 'Log In', onPress: () => navigation.replace('PhoneEntry', { intent: 'LOGIN', phone }) },
        ]);
      } else if (apiErr?.code === 'USER_NOT_FOUND') {
        Alert.alert('Not registered', 'Please sign up first.', [
          { text: 'Sign Up', onPress: () => navigation.replace('PhoneEntry', { intent: 'SIGNUP', phone }) },
        ]);
      } else if (apiErr?.code === 'INVALID_OTP') {
        const remaining = apiErr.details?.[0]?.remainingAttempts;
        setError(
          remaining !== undefined
            ? `Invalid OTP. ${remaining} attempts remaining.`
            : apiErr.message,
        );
      } else if (apiErr?.code === 'OTP_LOCKOUT') {
        setError('Too many attempts. Try again in 15 minutes.');
      } else {
        setError(apiErr?.message ?? 'Verification failed');
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Text style={styles.back}>←</Text>
        </Pressable>
      </View>
      <View style={styles.content}>
        <Text style={styles.title}>Verify your number</Text>
        <Text style={styles.subtitle}>OTP sent to +91 {maskPhone(phone)}</Text>

        <TurnstileWebView
          resetKey={turnstileKey}
          onToken={setCaptchaToken}
          onError={() => setCaptchaToken(null)}
        />

        {!otpSent ? (
          <Button
            title="Send OTP"
            onPress={sendOtp}
            loading={sending}
            disabled={!captchaToken}
            style={styles.sendBtn}
          />
        ) : (
          <>
            <Text style={styles.label}>Enter OTP</Text>
            <OTPInput value={otp} onChange={setOtp} disabled={verifying} />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.resend}>
              {timer > 0 ? (
                <Text style={styles.timer}>Resend OTP in {timer}s</Text>
              ) : (
                <Pressable onPress={sendOtp}>
                  <Text style={styles.resendLink}>Resend OTP</Text>
                </Pressable>
              )}
            </View>
            <Button
              title="Verify"
              onPress={verifyOtp}
              loading={verifying}
              disabled={otp.some((d) => !d)}
            />
          </>
        )}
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
  subtitle: { ...typography.body, color: colors.textSecondary, marginBottom: spacing.lg },
  sendBtn: { marginTop: spacing.lg },
  label: { ...typography.label, color: colors.text, marginTop: spacing.lg, marginBottom: 12 },
  error: { color: colors.error, marginTop: 8, fontSize: 14 },
  resend: { alignItems: 'center', marginVertical: spacing.lg },
  timer: { color: colors.textSecondary, fontSize: 14 },
  resendLink: { color: colors.primary, fontWeight: '600', fontSize: 14 },
});
