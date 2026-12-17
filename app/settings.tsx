import { StyleSheet, View } from 'react-native';
import { confirmAsync, notify } from '@/lib/dialog';
import { router, Stack } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Checkbox, Chip, ChoiceRow, LanguageToggle, Screen } from '@/components/ui';
import { syncNotificationPrefs } from '@/features/notifications/push';
import { saveConsents } from '@/api/onboarding';
import { getSupabase } from '@/api/supabase';
import { getAuthService } from '@/features/auth/authService';
import { useIsStaff } from '@/features/admin/api';
import { getLocalDb } from '@/db';
import { loadSampleData } from '@/db/sample';
import { LEDGER_KEY, useDownloadLedger } from '@/features/ledger/hooks';
import { config } from '@/lib/config';
import { useSessionStore } from '@/stores/session';
import { useSettingsStore, type ThemeMode } from '@/stores/settings';
import { space, useTheme } from '@/theme';

const MODES: ThemeMode[] = ['system', 'light', 'dark'];
const modeKey = { system: 'settings.themeSystem', light: 'settings.themeLight', dark: 'settings.themeDark' } as const;

export default function SettingsScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const { themeMode, setThemeMode, quietHours, setQuietHours, pushEnabled, setPushEnabled } = useSettingsStore();
  const { consents, setConsents, signOut, accountType } = useSessionStore();
  const qc = useQueryClient();
  const staff = useIsStaff();
  const download = useDownloadLedger();
  const downloadRecords = () =>
    download.mutate(undefined, {
      onSuccess: (r) => notify(r && r.customers + r.entries + r.payments > 0 ? t('settings.downloaded', r) : t('settings.downloadNone')),
      onError: (e) => notify(t('settings.downloadFailed', { reason: e.message })),
    });

  const loadSample = async () => {
    const { repo } = await getLocalDb();
    await loadSampleData(repo);
    await qc.invalidateQueries({ queryKey: LEDGER_KEY });
    notify(t('settings.sampleLoaded'));
  };

  const requestDeletion = async () => {
    const ok = await confirmAsync({
      title: t('exportData.deleteTitle'),
      message: t('exportData.deleteConfirm'),
      confirmLabel: t('settings.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    const sb = getSupabase();
    if (!sb) return notify(t('exportData.deleteOffline'));
    const { error } = await sb.rpc('request_account_deletion');
    if (error && __DEV__) console.warn(`[settings] request_account_deletion failed: ${error.message}`);
    notify(error ? t('exportData.deleteOffline') : t('exportData.deleteRequested'));
  };

  const doSignOut = async () => {
    let repo: Awaited<ReturnType<typeof getLocalDb>>['repo'] | null = null;
    try {
      repo = (await getLocalDb()).repo;
      const pending = await repo.outboxCounts();
      const n = pending.queued + pending.failed;
      // Business entries not yet on the server would be lost: ask first. A household account never
      // sends ledger entries, so anything left over belongs to an earlier account on this device.
      if (n > 0 && accountType !== 'household') {
        const ok = await confirmAsync({
          title: t('settings.signOut'),
          message: t('settings.signOutPending', { n }),
          confirmLabel: t('settings.signOutAnyway'),
          cancelLabel: t('common.cancel'),
          destructive: true,
        });
        if (!ok) return;
      }
    } catch (e) {
      if (__DEV__) console.warn('[settings] could not check unsent entries', e);
    }
    try {
      await getAuthService().signOut();
    } catch (e) {
      if (__DEV__) console.warn('[settings] sign out on server failed; signing out on this device', e);
    }
    try {
      await repo?.wipe();
    } catch (e) {
      if (__DEV__) console.warn('[settings] could not clear local data', e);
    }
    qc.clear();
    signOut();
    router.replace('/');
  };

  const updateConsent = (patch: Partial<typeof consents>) => {
    const next = { ...consents, ...patch };
    setConsents(next);
    void saveConsents(next).catch(() => undefined);
  };

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('settings.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <Card>
        <View style={styles.row}>
          <AppText variant="title">{t('settings.language')}</AppText>
          <LanguageToggle onDark={false} />
        </View>
      </Card>
      <Card>
        <AppText variant="title">{t('settings.theme')}</AppText>
        <View style={styles.chips}>
          {MODES.map((m) => (
            <Chip key={m} label={t(modeKey[m])} selected={themeMode === m} onPress={() => setThemeMode(m)} />
          ))}
        </View>
      </Card>
      <Card>
        <AppText variant="title">{t('settings.consents')}</AppText>
        <Checkbox label={t('privacy.whatsapp')} checked={consents.whatsappUpdates} onChange={(v) => updateConsent({ whatsappUpdates: v })} />
        <Checkbox label={t('privacy.marketing')} checked={consents.marketing} onChange={(v) => updateConsent({ marketing: v })} />
        <Checkbox testID="push-enabled" label={t('notifications.push')} checked={pushEnabled} onChange={(v) => { setPushEnabled(v); void syncNotificationPrefs().catch(() => undefined); }} />
        <Checkbox label={t('settings.quietHours')} checked={quietHours.enabled} onChange={(v) => { setQuietHours({ ...quietHours, enabled: v }); void syncNotificationPrefs().catch(() => undefined); }} />
        {quietHours.enabled ? (
          <>
            <AppText variant="secondary">{t('notifications.quietFrom')}</AppText>
            <ChoiceRow options={['20', '21', '22', '23'] as const} value={String(quietHours.startHour) as '21'} label={(h) => `${h}:00`}
              onChange={(h) => { setQuietHours({ ...quietHours, startHour: Number(h) }); void syncNotificationPrefs().catch(() => undefined); }} />
            <AppText variant="secondary">{t('notifications.quietTo')}</AppText>
            <ChoiceRow options={['6', '7', '8', '9'] as const} value={String(quietHours.endHour) as '8'} label={(h) => `${h}:00`}
              onChange={(h) => { setQuietHours({ ...quietHours, endHour: Number(h) }); void syncNotificationPrefs().catch(() => undefined); }} />
            <AppText variant="secondary">{t('notifications.quietNote')}</AppText>
          </>
        ) : null}
        <AppText variant="secondary">{t('notifications.whatsappNote')}</AppText>
      </Card>
      {staff.data ? (
        <Button icon="shield-checkmark-outline" label={t('admin.open')} onPress={() => router.push('/admin')} testID="open-admin" />
      ) : null}
      <Button variant="secondary" icon="notifications-outline" label={t('settings.notifications')} onPress={() => router.push('/notifications')} testID="open-notifications" />
      {getSupabase() && accountType !== 'household' ? (
        <Button variant="secondary" icon="cloud-download-outline" label={t('settings.downloadRecords')} loading={download.isPending}
          onPress={downloadRecords} testID="download-records" />
      ) : null}
      <Button variant="secondary" icon="download" label={t('settings.export')} onPress={() => router.push('/export')} testID="open-export" />
      <Button variant="danger" label={t('settings.delete')} accessibilityHint={t('settings.deleteNote')} onPress={requestDeletion} testID="request-delete" />
      {__DEV__ || config.devAuth ? (
        <Button variant="secondary" label={t('settings.loadSample')} onPress={loadSample} testID="load-sample" />
      ) : null}
      <Button variant="secondary" label={t('settings.signOut')} onPress={doSignOut} testID="sign-out" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
});
