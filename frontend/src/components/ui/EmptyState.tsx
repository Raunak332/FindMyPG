import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, space } from '@/styles/theme';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  message?: string;
  icon?: IconName;
  tone?: 'neutral' | 'danger';
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  /** Free-form extra content rendered under the text. */
  action?: React.ReactNode;
  compact?: boolean;
}

export function EmptyState({
  title,
  message,
  icon = 'search',
  tone = 'neutral',
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  action,
  compact,
}: EmptyStateProps) {
  return (
    <View style={[styles.container, compact && styles.compact]} accessibilityRole="summary">
      <View style={[styles.iconWrap, tone === 'danger' && styles.iconDanger]}>
        <Icon name={icon} size={24} color={tone === 'danger' ? colors.danger : colors.primary} />
      </View>
      <Text variant="h3" align="center">
        {title}
      </Text>
      {message ? (
        <Text variant="body" tone="secondary" align="center" style={styles.message}>
          {message}
        </Text>
      ) : null}
      {(actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction) ? (
        <View style={styles.actions}>
          {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} fullWidth={false} /> : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <Button title={secondaryActionLabel} variant="outline" onPress={onSecondaryAction} fullWidth={false} />
          ) : null}
        </View>
      ) : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[6],
    paddingVertical: space[12],
    gap: space[2],
    alignSelf: 'center',
    maxWidth: 420,
    width: '100%',
  },
  compact: { paddingVertical: space[8] },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space[2],
  },
  iconDanger: { backgroundColor: colors.dangerSoft },
  message: { maxWidth: 340 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3], marginTop: space[4] },
});
