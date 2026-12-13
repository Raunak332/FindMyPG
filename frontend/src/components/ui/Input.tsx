import React, { forwardRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { colors, fontFamily, radius, space } from '@/styles/theme';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: IconName;
  /** Static text rendered inside the field before the value, e.g. "+91" or "₹". */
  prefix?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

export const Input = forwardRef<React.ComponentRef<typeof TextInput>, InputProps>(function Input(
  { label, error, hint, leftIcon, prefix, containerStyle, style, onFocus, onBlur, editable = true, ...props },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.borderStrong;

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text variant="label" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.field,
          { borderColor },
          focused && styles.fieldFocused,
          error ? styles.fieldError : null,
          !editable && styles.fieldDisabled,
        ]}
      >
        {leftIcon ? <Icon name={leftIcon} size={18} color={colors.textMuted} /> : null}
        {prefix ? (
          <View style={styles.prefix}>
            <Text variant="bodyStrong">{prefix}</Text>
            <View style={styles.prefixDivider} />
          </View>
        ) : null}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.textMuted}
          editable={editable}
          accessibilityLabel={label}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, style]}
          {...props}
        />
      </View>
      {error ? (
        <View style={styles.messageRow} accessibilityLiveRegion="polite">
          <Icon name="alert-circle" size={14} color={colors.danger} />
          <Text variant="small" tone="danger" style={styles.flex}>
            {error}
          </Text>
        </View>
      ) : hint ? (
        <Text variant="small" tone="muted" style={styles.hint}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { marginBottom: space[5] },
  label: { marginBottom: space[2] },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: 52,
    paddingHorizontal: space[4],
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  fieldFocused: { borderWidth: 1.5 },
  fieldError: { backgroundColor: colors.dangerSoft },
  fieldDisabled: { backgroundColor: colors.surfaceSubtle },
  prefix: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginRight: space[1] },
  prefixDivider: { width: 1, height: 22, backgroundColor: colors.border },
  input: {
    flex: 1,
    alignSelf: 'stretch',
    fontFamily: fontFamily.medium,
    fontSize: 16,
    color: colors.text,
    paddingVertical: space[3],
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  messageRow: { flexDirection: 'row', alignItems: 'center', gap: space[1.5], marginTop: space[2] },
  hint: { marginTop: space[2] },
  flex: { flex: 1 },
});
