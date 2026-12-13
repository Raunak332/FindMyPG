import React, { useRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { colors } from '@/styles/theme';

interface OTPInputProps {
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
}

export function OTPInput({ value, onChange, disabled }: OTPInputProps) {
  const refs = useRef<(React.ComponentRef<typeof TextInput> | null)[]>([]);

  const handleChange = (index: number, text: string) => {
    if (!/^\d*$/.test(text)) return;
    const next = [...value];
    next[index] = text.slice(-1);
    onChange(next);
    if (text && index < 5) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !value[index] && index > 0) {
      refs.current[index - 1]?.focus();
    }
  };

  return (
    <View style={styles.container}>
      {value.map((digit, index) => (
        <TextInput
          key={index}
          ref={(el) => {
            refs.current[index] = el;
          }}
          accessibilityLabel={`OTP digit ${index + 1}`}
          value={digit}
          onChangeText={(text) => handleChange(index, text)}
          onKeyPress={({ nativeEvent }) => handleKeyPress(index, nativeEvent.key)}
          keyboardType="number-pad"
          maxLength={1}
          editable={!disabled}
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          style={[styles.cell, digit ? styles.cellFilled : null]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  cell: {
    width: 48,
    height: 48,
    textAlign: 'center',
    fontSize: 20,
    backgroundColor: colors.surfaceVariant,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
  },
  cellFilled: { borderColor: colors.primary },
});
