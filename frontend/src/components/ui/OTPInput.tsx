import React, { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { colors, fontFamily, radius, space } from '@/styles/theme';
import { Text } from './Text';

interface OTPInputProps {
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  error?: boolean;
  length?: number;
}

/**
 * Six visual cells backed by a single hidden input, so SMS autofill and
 * paste work on every platform and backspace behaves naturally.
 */
export function OTPInput({ value, onChange, disabled, error, length = 6 }: OTPInputProps) {
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const code = value.join('');

  const handleChange = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, length);
    onChange(Array.from({ length }, (_, i) => digits[i] ?? ''));
  };

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      accessibilityLabel="One-time password"
      style={styles.container}
    >
      {Array.from({ length }, (_, i) => {
        const digit = code[i] ?? '';
        const active = focused && (i === code.length || (i === length - 1 && code.length === length));
        return (
          <View
            key={i}
            style={[
              styles.cell,
              digit ? styles.cellFilled : null,
              active && styles.cellActive,
              error && styles.cellError,
            ]}
          >
            <Text style={styles.digit}>{digit}</Text>
            {active && !digit ? <View style={styles.caret} /> : null}
          </View>
        );
      })}
      <TextInput
        ref={inputRef}
        value={code}
        onChangeText={handleChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        maxLength={length}
        editable={!disabled}
        autoFocus
        caretHidden
        accessibilityLabel="Enter 6-digit code"
        style={styles.hiddenInput}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', gap: space[2], position: 'relative' },
  cell: {
    flex: 1,
    maxWidth: 56,
    aspectRatio: 0.86,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cellFilled: { backgroundColor: colors.surface, borderColor: colors.borderStrong },
  cellActive: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.surface },
  cellError: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  digit: { fontFamily: fontFamily.bold, fontSize: 22, color: colors.text },
  caret: { position: 'absolute', width: 2, height: 22, backgroundColor: colors.primary, borderRadius: 1 },
  hiddenInput: {
    ...StyleSheet.absoluteFill,
    opacity: 0.01,
    color: 'transparent',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
});
