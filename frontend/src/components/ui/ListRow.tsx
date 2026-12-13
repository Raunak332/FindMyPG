import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, space } from '@/styles/theme';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { focusRing, webCursor, type InteractionState } from './interaction';

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  tone?: 'default' | 'danger';
  onPress?: () => void;
  /** Trailing element (e.g. a Switch). Defaults to a chevron when pressable. */
  trailing?: React.ReactNode;
  external?: boolean;
  disabled?: boolean;
}

/** Settings-style row used inside grouped lists. */
export function ListRow({ title, subtitle, icon, tone = 'default', onPress, trailing, external, disabled }: ListRowProps) {
  const color = tone === 'danger' ? colors.danger : colors.text;
  const content = (
    <>
      {icon ? (
        <View style={[styles.iconWrap, tone === 'danger' && styles.iconDanger]}>
          <Icon name={icon} size={18} color={tone === 'danger' ? colors.danger : colors.text} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Text variant="bodyStrong" style={{ color }}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (onPress ? (
          <Icon name={external ? 'external-link' : 'chevron-right'} size={18} color={colors.textMuted} />
        ) : null)}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={external ? 'link' : 'button'}
      accessibilityLabel={title}
      style={(state) => {
        const s = state as InteractionState;
        return [
          styles.row,
          webCursor,
          (s.pressed || s.hovered) && styles.active,
          disabled && styles.disabled,
          focusRing(s, -2),
        ];
      }}
    >
      {content}
    </Pressable>
  );
}

/** Rounded container that groups ListRows with hairline separators. */
export function ListGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.groupWrap}>
      {title ? (
        <Text variant="overline" tone="muted" style={styles.groupTitle}>
          {title}
        </Text>
      ) : null}
      <View style={styles.group}>
        {items.map((child, i) => (
          <View key={i}>
            {i > 0 ? <View style={styles.separator} /> : null}
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 60,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    backgroundColor: colors.surface,
  },
  active: { backgroundColor: colors.surfaceSubtle },
  disabled: { opacity: 0.5 },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconDanger: { backgroundColor: colors.dangerSoft },
  text: { flex: 1, gap: 2 },
  groupWrap: { gap: space[2] },
  groupTitle: { paddingHorizontal: space[1] },
  group: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space[4] + 36 + space[3] },
});
