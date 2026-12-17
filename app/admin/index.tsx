import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, TextField } from '@/components/ui';
import { AdminGate, errText } from '@/features/admin/AdminGate';
import { adminApi, useAdminMutation, useAdminStaff, useAdminVerifications } from '@/features/admin/api';
import { useNextOnboardingRoute } from '@/features/onboarding/useOnboardingStep';
import { formatIndianPhone } from '@/lib/format';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

/** Tolofy staff home: ID checks, areas and times, the pincode checker, and who else is staff. */
export default function AdminHome() {
  const { t } = useTranslation();
  return (
    <AdminGate title={t('admin.title')}>
      <Menu />
      <StaffCard />
    </AdminGate>
  );
}

function Menu() {
  const { t } = useTranslation();
  const ids = useAdminVerifications();
  const next = useNextOnboardingRoute();
  const n = ids.data?.pending.length ?? 0;
  return (
    <>
      <Button icon="id-card-outline" label={t('admin.ids')} subLabel={ids.data ? t('admin.idsCount', { n }) : undefined}
        onPress={() => router.push('/admin/ids')} testID="admin-open-ids" />
      <Button variant="secondary" icon="map-outline" label={t('admin.areas')} onPress={() => router.push('/admin/areas')} testID="admin-open-areas" />
      <Button variant="secondary" icon="help-circle-outline" label={t('admin.coverage')} onPress={() => router.push('/admin/coverage')} testID="admin-open-coverage" />
      {next === '/home' || next === '/household' ? (
        <Button variant="secondary" icon="arrow-back" label={t('admin.backToApp')} onPress={() => router.replace(next as Href)} testID="admin-back-to-app" />
      ) : (
        <Button variant="secondary" icon="briefcase-outline" label={t('admin.setUpAccount')} onPress={() => router.replace(next as Href)} testID="admin-set-up-account" />
      )}
      <Button variant="secondary" icon="settings-outline" label={t('admin.settings')} onPress={() => router.push('/settings')} testID="admin-settings" />
    </>
  );
}

function StaffCard() {
  const { t } = useTranslation();
  const p = useTheme();
  const me = useSessionStore((s) => s.userId);
  const staff = useAdminStaff();
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const add = useAdminMutation((_: void) => adminApi.addStaff(phone.trim(), note.trim() || null));
  const remove = useAdminMutation((id: string) => adminApi.removeStaff(id));
  return (
    <Card testID="admin-staff">
      <AppText variant="title">{t('admin.staff')}</AppText>
      {staff.error ? <AppText color={p.errorText}>{errText(staff.error)}</AppText> : null}
      {staff.data?.map((m) => (
        <View key={m.userId} style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{`${formatIndianPhone(m.phone)} ${m.userId === me ? t('admin.you') : ''}`}</AppText>
            {m.note ? <AppText variant="secondary">{m.note}</AppText> : null}
          </View>
          {m.userId !== me ? (
            <Button variant="secondary" label={t('admin.remove')} onPress={() => remove.mutate(m.userId)} testID={`admin-staff-remove-${m.userId}`} />
          ) : null}
        </View>
      ))}
      <AppText variant="bodyStrong">{t('admin.addStaff')}</AppText>
      <AppText variant="secondary">{t('admin.addStaffNote')}</AppText>
      <TextField label={t('admin.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={14} testID="admin-staff-phone" />
      <TextField label={t('admin.note')} value={note} onChangeText={setNote} maxLength={80} testID="admin-staff-note" />
      <Button label={t('admin.add')} disabled={phone.replace(/\D/g, '').length < 10} loading={add.isPending}
        onPress={() => add.mutate(undefined, { onSuccess: () => { setPhone(''); setNote(''); } })} testID="admin-staff-add" />
      {add.error ? <AppText color={p.errorText}>{errText(add.error)}</AppText> : null}
      {remove.error ? <AppText color={p.errorText}>{errText(remove.error)}</AppText> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
