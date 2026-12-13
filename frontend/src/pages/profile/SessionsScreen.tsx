import React from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { authApi } from '@/api/auth.api';
import { getApiError } from '@/api/client';
import { tokenStorage } from '@/services/tokenStorage';
import { useAuthStore } from '@/store';
import { QUERY_KEYS } from '@/constants/query';
import { Text } from '@/components/ui/Text';
import { Icon } from '@/components/ui/Icon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ScreenContainer, ScreenHeader } from '@/components/layout/ScreenContainer';
import { colors, layout, radius, space, useResponsive } from '@/styles/theme';
import type { AccountStackParamList } from '@/navigation/types';
import type { RootStackParamList } from '@/navigation/types';
import type { NavigationProp } from '@react-navigation/native';
import type { Session } from '@/types';

type Props = NativeStackScreenProps<AccountStackParamList, 'Sessions'>;

export function SessionsScreen({ navigation }: Props) {
  const rootNav = navigation.getParent()?.getParent<NavigationProp<RootStackParamList>>();
  const sessionId = useAuthStore((s) => s.sessionId);
  const queryClient = useQueryClient();

  const { gutter } = useResponsive();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.sessions,
    queryFn: async () => (await authApi.listSessions()).data.sessions,
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => authApi.revokeSession(id),
    onSuccess: async (_, revokedId) => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.sessions });
      if (revokedId === sessionId) {
        await tokenStorage.clearAll();
        useAuthStore.getState().clearAuth();
        queryClient.clear();
        rootNav?.reset({ index: 0, routes: [{ name: 'Auth', params: { screen: 'Welcome' } }] });
      } else {
        Toast.show({ type: 'success', text1: 'Device logged out' });
      }
    },
    onError: (err) => {
      Toast.show({ type: 'error', text1: getApiError(err)?.message ?? 'Failed to revoke' });
    },
  });

  const confirmRevoke = (session: Session) => {
    Alert.alert('Log out this device?', session.deviceLabel ?? 'Unknown device', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => revokeMutation.mutate(session.sessionId) },
    ]);
  };

  const renderItem = ({ item }: { item: Session }) => {
    const label = item.deviceLabel ?? (item.current ? 'This device' : 'Unknown device');
    const lastActive = new Date(item.lastActiveAt).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return (
      <View style={styles.row}>
        <View style={styles.deviceIcon}>
          <Icon name="smartphone" size={18} color={colors.text} />
        </View>
        <View style={styles.rowInfo}>
          <View style={styles.titleRow}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
              {label}
            </Text>
            {item.current ? <Badge tone="brand" label="This device" /> : null}
          </View>
          <Text variant="small" tone="secondary">
            Last active {lastActive}
          </Text>
        </View>
        {!item.current ? (
          <Button
            title="Log out"
            variant="outline"
            size="sm"
            fullWidth={false}
            onPress={() => confirmRevoke(item)}
            loading={revokeMutation.isPending && revokeMutation.variables === item.sessionId}
            accessibilityLabel={`Log out ${label}`}
          />
        ) : null}
      </View>
    );
  };

  return (
    <ScreenContainer>
      <ScreenHeader title="Devices & sessions" onBack={() => navigation.goBack()} bordered />
      {isLoading ? (
        <View style={[styles.list, { paddingHorizontal: gutter }]}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={72} radius={radius.md} style={styles.skeleton} />
          ))}
        </View>
      ) : error ? (
        <EmptyState
          icon="cloud-off"
          tone="danger"
          title="Couldn't load your sessions"
          message="Check your connection and try again."
          actionLabel="Try again"
          onAction={() => void refetch()}
        />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => item.sessionId}
          renderItem={renderItem}
          contentContainerStyle={[styles.list, { paddingHorizontal: gutter }]}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListHeaderComponent={
            <Text variant="small" tone="secondary" style={styles.intro}>
              You're logged in on these devices. Log out of any you don't recognise.
            </Text>
          }
          ListEmptyComponent={<EmptyState icon="monitor" title="No active sessions" compact />}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: { paddingTop: space[5], paddingBottom: space[12], width: '100%', maxWidth: layout.maxReadableWidth + 2 * space[8], alignSelf: 'center' },
  intro: { marginBottom: space[4] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[4],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  deviceIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowInfo: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  shrink: { flexShrink: 1 },
  separator: { height: space[3] },
  skeleton: { marginBottom: space[3] },
});
