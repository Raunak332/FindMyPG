import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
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
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { focusRing, webCursor, type InteractionState } from '@/components/ui/interaction';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { colors, radius, space } from '@/styles/theme';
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
  const lastAutoSubmitted = useRef<string | null>(null);
  const displayPhone = `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;
  const isSignup = intent === 'SIGNUP';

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
        Alert.alert('Service unavailable', 'Please try again in a minute.');
      } else if (apiErr?.status === 429) {
        setError('Too many codes requested. Please wait 15 minutes and try again.');
      } else {
        setError(apiErr?.message ?? 'Failed to send OTP');
      }
    } finally {
      setSending(false);
      // Turnstile tokens are single-use: every send needs a fresh check.
      setTurnstileKey((k) => k + 1);
      setCaptchaToken(null);
    }
  };

  /** Resend goes back through the security check, which needs a new token. */
  const resend = () => {
    setOtp(Array(6).fill(''));
    setError(undefined);
    setOtpSent(false);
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

  // Submit automatically once all six digits are entered (once per distinct code).
  useEffect(() => {
    const code = otp.join('');
    if (otpSent && code.length === 6 && !verifying && lastAutoSubmitted.current !== code) {
      lastAutoSubmitted.current = code;
      void verifyOtp();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp, otpSent]);

  const changeNumber = (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={() => navigation.goBack()}
      style={(s) => [webCursor, focusRing(s as InteractionState)]}
    >
      <Text variant="bodyStrong" tone="primary">
        Change
      </Text>
    </Pressable>
  );

  return (
    <AuthLayout
      onBack={() => navigation.goBack()}
      step={{ current: 2, total: isSignup ? 3 : 2 }}
      title={otpSent ? 'Enter the 6-digit code' : 'Verify your number'}
      subtitle={
        <View style={styles.subtitleRow}>
          <Text variant="body" tone="secondary">
            {otpSent ? 'Sent on WhatsApp to ' : 'We’ll send a code on WhatsApp to '}
            <Text variant="bodyStrong">{displayPhone}</Text>
          </Text>
          {changeNumber}
        </View>
      }
      footer={
        !otpSent ? (
          <Button title="Send code" size="lg" onPress={sendOtp} loading={sending} disabled={!captchaToken} />
        ) : (
          <Button
            title="Verify and continue"
            size="lg"
            onPress={verifyOtp}
            loading={verifying}
            disabled={otp.some((d) => !d)}
          />
        )
      }
    >
      {!otpSent ? (
        <View style={styles.captcha}>
          <View style={styles.captchaHead}>
            <Icon name="shield" size={16} color={colors.textSecondary} />
            <Text variant="smallStrong" tone="secondary">
              Quick security check
            </Text>
          </View>
          <TurnstileWebView
            resetKey={turnstileKey}
            onToken={setCaptchaToken}
            onError={() => setCaptchaToken(null)}
          />
          {error ? (
            <View style={styles.errorRow} accessibilityLiveRegion="polite">
              <Icon name="alert-circle" size={14} color={colors.danger} />
              <Text variant="small" tone="danger" style={styles.flex}>
                {error}
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View>
          <OTPInput
            value={otp}
            onChange={(v) => {
              setOtp(v);
              if (error) setError(undefined);
            }}
            disabled={verifying}
            error={!!error}
          />
          {error ? (
            <View style={styles.errorRow} accessibilityLiveRegion="polite">
              <Icon name="alert-circle" size={14} color={colors.danger} />
              <Text variant="small" tone="danger" style={styles.flex}>
                {error}
              </Text>
            </View>
          ) : null}
          <View style={styles.resend}>
            {timer > 0 ? (
              <Text variant="small" tone="secondary">
                Didn’t get it? Resend in 0:{String(timer).padStart(2, '0')}
              </Text>
            ) : (
              <Pressable
                onPress={resend}
                disabled={sending}
                accessibilityRole="button"
                style={(s) => [styles.resendBtn, webCursor, focusRing(s as InteractionState)]}
              >
                <Icon name="rotate-cw" size={14} color={colors.primary} />
                <Text variant="smallStrong" tone="primary">
                  {sending ? 'Sending…' : 'Resend code'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  subtitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[2] },
  captcha: {
    gap: space[3],
    padding: space[4],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSubtle,
  },
  captchaHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: space[1.5], marginTop: space[3] },
  resend: { marginTop: space[6] },
  resendBtn: { flexDirection: 'row', alignItems: 'center', gap: space[1.5], alignSelf: 'flex-start' },
});
