import React from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { authApi } from '@/api/auth.api';
import { getApiError } from '@/api/client';
import { tokenStorage } from '@/services/tokenStorage';
import { useAuthStore } from '@/store';
import { QUERY_KEYS } from '@/constants/query';
import { colors, spacing, typography } from '@/styles/theme';
import type { AccountStackParamList } from '@/navigation/types';
import type { RootStackParamList } from '@/navigation/types';
import type { NavigationProp } from '@react-navigation/native';
import type { Session } from '@/types';

type Props = NativeStackScreenProps<AccountStackParamList, 'Sessions'>;

export function SessionsScreen({ navigation }: Props) {
  const rootNav = navigation.getParent()?.getParent<NavigationProp<RootStackParamList>>();
  const sessionId = useAuthStore((s) => s.sessionId);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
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
        Toast.show({ type: 'success', text1: 'Session revoked' });
      }
    },
    onError: (err) => {
      Toast.show({ type: 'error', text1: getApiError(err)?.message ?? 'Failed to revoke' });
    },
  });

  const confirmRevoke = (session: Session) => {
    Alert.alert('Revoke session?', session.deviceLabel ?? 'Unknown device', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Revoke', style: 'destructive', onPress: () => revokeMutation.mutate(session.sessionId) },
    ]);
  };

  const renderItem = ({ item }: { item: Session }) => (
    <View style={styles.row}>
      <View style={styles.rowInfo}>
        <Text style={styles.device}>{item.deviceLabel ?? 'This device'}</Text>
        <Text style={styles.date}>Last active: {new Date(item.lastActiveAt).toLocaleDateString()}</Text>
        {item.current && <Text style={styles.current}>Current session</Text>}
      </View>
      {!item.current && (
        <Pressable onPress={() => confirmRevoke(item)}>
          <Text style={styles.revoke}>Revoke</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()}>
          <Text style={styles.back}>←</Text>
        </Pressable>
        <Text style={styles.title}>Active Sessions</Text>
        <View style={{ width: 24 }} />
      </View>
      {isLoading ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => item.sessionId}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>No sessions found</Text>}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.border },
  back: { fontSize: 24 },
  title: { ...typography.title, fontSize: 18 },
  loader: { marginTop: spacing.xl },
  list: { padding: spacing.md },
  row: { flexDirection: 'row', backgroundColor: colors.white, padding: spacing.md, borderRadius: 10, marginBottom: spacing.sm, alignItems: 'center' },
  rowInfo: { flex: 1 },
  device: { fontSize: 16, fontWeight: '500', color: colors.text },
  date: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  current: { fontSize: 12, color: colors.primary, marginTop: 4 },
  revoke: { color: colors.error, fontWeight: '600' },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: spacing.xl },
});
