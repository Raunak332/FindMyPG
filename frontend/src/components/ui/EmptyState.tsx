import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '@/styles/theme';

interface EmptyStateProps {
  title: string;
  message?: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {action}
    </View>
  );
}

export function PGCardSkeleton() {
  return (
    <View style={styles.skeleton}>
      <View style={styles.skeletonImage} />
      <View style={styles.skeletonLine} />
      <View style={[styles.skeletonLine, styles.skeletonLineShort]} />
      <View style={[styles.skeletonLine, styles.skeletonLineMedium]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  title: { fontSize: 18, fontWeight: '600', color: colors.text, textAlign: 'center' },
  message: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  skeleton: {
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  skeletonImage: { height: 180, backgroundColor: colors.surfaceVariant },
  skeletonLine: {
    height: 16,
    backgroundColor: colors.surfaceVariant,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    borderRadius: 4,
  },
  skeletonLineShort: { width: '40%' },
  skeletonLineMedium: { width: '60%', marginBottom: spacing.md },
});
