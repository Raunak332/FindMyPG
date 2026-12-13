import React from 'react';
import { Input } from './Input';

interface PhoneInputProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
}

/** Indian mobile number field: fixed +91 prefix, digits only, max 10. */
export function PhoneInput({ value, onChange, error, autoFocus, onSubmitEditing }: PhoneInputProps) {
  return (
    <Input
      label="Mobile number"
      prefix="+91"
      value={value}
      onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 10))}
      placeholder="98765 43210"
      keyboardType="phone-pad"
      textContentType="telephoneNumber"
      autoComplete="tel"
      maxLength={10}
      autoFocus={autoFocus}
      returnKeyType="done"
      onSubmitEditing={onSubmitEditing}
      error={error}
      hint="We'll text a 6-digit code to this number."
    />
  );
}
