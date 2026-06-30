import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Input } from './Input';
import { colors } from '@/styles/theme';

interface PhoneInputProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

export function PhoneInput({ value, onChange, error }: PhoneInputProps) {
  return (
    <View>
      <Text style={styles.label}>Mobile Number</Text>
      <View style={styles.row}>
        <View style={styles.prefix}>
          <Text style={styles.prefixText}>+91</Text>
        </View>
        <Input
          value={value}
          onChangeText={(text) => {
            const digits = text.replace(/\D/g, '').slice(0, 10);
            onChange(digits);
          }}
          placeholder="98765 43210"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          maxLength={10}
          style={styles.input}
          error={error}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '500', color: colors.text, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  prefix: {
    height: 48,
    paddingHorizontal: 12,
    backgroundColor: colors.surfaceVariant,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  prefixText: { fontSize: 16, color: colors.text },
  input: { flex: 1, marginBottom: 0 },
});
