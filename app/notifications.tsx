import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, EmptyState, Screen } from '@/components/ui';
import { getSupabase } from '@/api/supabase';
import { tDynamic } from '@/i18n/dynamic';
import { formatDateTime } from '@/lib/format';
import { space, useTheme } from '@/theme';

interface Item { id: string; kind: string; params: Record<string, unknown>; created_at: string; read: boolean }

const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  pool_invitation: 'git-merge-outline', requirement_expiring: 'time-outline', dispute_raised: 'chatbubbles-outline',
  dues_reminder: 'wallet-outline', pickup_update: 'home-outline', subscription_renewal: 'card-outline',
  offer_accepted: 'checkmark-circle-outline', pickup_assigned: 'person-outline', pickup_reminder: 'alarm-outline',
  pickup_reassigned: 'swap-horizontal', pickup_no_show: 'alert-circle-outline', waitlist_slot_open: 'calendar-outline',
};

/** In-app inbox: every notification lands here, whatever channels delivered it. */
export default function NotificationsScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const qc = useQueryClient();
  const sb = getSupabase();
  const q = useQuery({
    queryKey: ['notifications'],
    enabled: !!sb,
    queryFn: async () => {
      const { data, error } = await sb!.rpc('my_notifications', { p_limit: 100 });
      if (error) throw error;
      return data as Item[];
    },
  });
  const read = useMutation({
    mutationFn: async () => { await sb!.rpc('mark_notifications_read'); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('notifications.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      {!sb ? <EmptyState icon="notifications-off-outline" title={t('notifications.devNote')} /> : null}
      {q.data && q.data.length === 0 ? <EmptyState icon="notifications-outline" title={t('notifications.empty')} /> : null}
      {q.data?.some((n) => !n.read) ? <Button variant="secondary" label={t('notifications.markRead')} onPress={() => read.mutate()} /> : null}
      {q.data?.map((n) => (
        <Card key={n.id}>
          <View style={styles.row}>
            <Ionicons name={ICONS[n.kind] ?? 'notifications-outline'} size={24} color={p.text} />
            <View style={styles.flex}>
              <AppText variant={n.read ? 'body' : 'bodyStrong'}>{tDynamic(t, `notifications.kinds.${n.kind}`, n.params)}</AppText>
              <AppText variant="secondary">{formatDateTime(n.created_at, lang)}</AppText>
            </View>
            {!n.read ? <View style={[styles.dot, { backgroundColor: p.primary }]} accessibilityLabel="new" /> : null}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md, alignItems: 'center' }, flex: { flex: 1 }, dot: { width: 10, height: 10, borderRadius: 5 } });
