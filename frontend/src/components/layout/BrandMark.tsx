import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, fontFamily } from '@/styles/theme';
import { Text } from '@/components/ui/Text';

interface BrandMarkProps {
  size?: number;
  /** "light" for use on dark/brand backgrounds. */
  variant?: 'default' | 'light';
  withWordmark?: boolean;
}

/** FindMyPG logo: a roofline-and-door glyph inside a rounded square, plus wordmark. */
export function BrandMark({ size = 32, variant = 'default', withWordmark = false }: BrandMarkProps) {
  const bg = variant === 'light' ? colors.white : colors.primary;
  const fg = variant === 'light' ? colors.primary : colors.white;
  const roof = size * 0.4;
  const stroke = Math.max(2, size * 0.085);

  return (
    <View style={styles.row} accessibilityRole="image" accessibilityLabel="FindMyPG">
      <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: bg, alignItems: 'center' }}>
        <View
          style={{
            position: 'absolute',
            top: size * 0.3,
            width: roof,
            height: roof,
            borderTopWidth: stroke,
            borderLeftWidth: stroke,
            borderColor: fg,
            borderTopLeftRadius: stroke * 0.6,
            transform: [{ rotate: '45deg' }],
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: size * 0.2,
            width: size * 0.15,
            height: size * 0.22,
            borderTopLeftRadius: size * 0.08,
            borderTopRightRadius: size * 0.08,
            backgroundColor: fg,
          }}
        />
      </View>
      {withWordmark ? (
        <Text
          style={{
            fontFamily: fontFamily.extrabold,
            fontSize: size * 0.62,
            letterSpacing: -0.5,
            color: variant === 'light' ? colors.white : colors.text,
          }}
        >
          FindMy
          <Text
            style={{
              fontFamily: fontFamily.extrabold,
              fontSize: size * 0.62,
              letterSpacing: -0.5,
              color: variant === 'light' ? colors.accent : colors.primary,
            }}
          >
            PG
          </Text>
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
