import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, StatusChip, TextField } from '@/components/ui';
import { AdminGate, errText } from '@/features/admin/AdminGate';
import { useCoverage, type Coverage } from '@/features/admin/api';
import { formatDate } from '@/lib/format';
import { space, useTheme } from '@/theme';

/** "Why can't households in this pincode book?" Every condition a pickup time needs, checked in one go. */
export default function AdminCoverage() {
  const { t } = useTranslation();
  const p = useTheme();
  const params = useLocalSearchParams<{ pincode?: string }>();
  const [pin, setPin] = useState(params.pincode ?? '');
  const [asked, setAsked] = useState<string | null>(params.pincode && /^\d{6}$/.test(params.pincode) ? params.pincode : null);
  const q = useCoverage(asked);
  return (
    <AdminGate title={t('admin.coverage')}>
      <TextField label={t('admin.pincode')} value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} testID="admin-cov-pincode" />
      <Button icon="search" label={t('admin.check')} disabled={!/^\d{6}$/.test(pin)} onPress={() => { setAsked(pin); void q.refetch(); }} testID="admin-cov-check" />
      {q.isFetching ? <ActivityIndicator color={p.primary} /> : null}
      {q.error ? <AppText color={p.errorText}>{errText(q.error)}</AppText> : null}
      {q.data ? <Result c={q.data} /> : null}
    </AdminGate>
  );
}

function Result({ c }: { c: Coverage }) {
  const { t, i18n } = useTranslation();
  const p = useTheme();
  const lang = i18n.language === 'hi' ? 'hi' : 'en';
  const tick = (ok: boolean, label: string) => <AppText key={label} color={ok ? p.text : p.errorText}>{`${ok ? '✓' : '✗'} ${label}`}</AppText>;
  return (
    <>
      <Card testID="admin-cov-result">
        {c.problems.length === 0 ? (
          <StatusChip status="verified" word={t('admin.allGood', { pincode: c.pincode })} testID="admin-cov-ok" />
        ) : c.problems.map((pr) => (
          <AppText key={pr} color={p.errorText} testID={`admin-cov-problem-${pr}`}>{`⚠ ${t(`admin.problems.${pr}`)}`}</AppText>
        ))}
        {c.problems.includes('no_area') || c.problems.includes('no_times') ? (
          <Button variant="secondary" icon="map-outline" label={t('admin.areas')} onPress={() => router.push('/admin/areas')} />
        ) : null}
        {c.problems.includes('none_verified') ? (
          <Button variant="secondary" icon="id-card-outline" label={t('admin.ids')} onPress={() => router.push('/admin/ids')} />
        ) : null}
      </Card>
      <Card>
        <AppText variant="title">{t('admin.areasFound')}</AppText>
        {c.zones.length === 0 ? <AppText variant="secondary">{t('admin.none')}</AppText> : c.zones.map((z) => (
          <AppText key={z.id}>{`${z.name}, ${z.city} · ${z.active ? t('admin.on') : t('admin.off')} · ${z.activeSlots}`}</AppText>
        ))}
      </Card>
      <Card>
        <AppText variant="title">{t('admin.upcoming')}</AppText>
        {c.slots.length === 0 ? <AppText variant="secondary">{t('admin.none')}</AppText> : c.slots.map((s) => (
          <View key={`${s.slotId}-${s.date}`} style={styles.item}>
            <AppText variant="bodyStrong">{`${formatDate(s.date, lang)} ${s.windowStart.slice(0, 5)}–${s.windowEnd.slice(0, 5)}`}</AppText>
            <AppText variant="secondary">{t('admin.booked', { taken: s.taken, capacity: s.capacity })}</AppText>
            <AppText color={s.eligible > 0 ? p.text : p.errorText}>{t('admin.eligible', { n: s.eligible })}</AppText>
          </View>
        ))}
      </Card>
      <Card>
        <AppText variant="title">{t('admin.collectors')}</AppText>
        {c.collectors.length === 0 ? <AppText variant="secondary">{t('admin.none')}</AppText> : c.collectors.map((x) => (
          <View key={x.orgId} style={styles.item} testID={`admin-cov-collector-${x.orgId}`}>
            <AppText variant="bodyStrong">{`${x.business}${x.name ? ` · ${x.name}` : ''} (${x.businessPincode})`}</AppText>
            {tick(x.accepts, t('admin.cond.accepts'))}
            {tick(x.verified, x.idPending && !x.verified ? t('admin.cond.idPending') : t('admin.cond.verified'))}
            {tick(x.serves, t('admin.cond.serves'))}
          </View>
        ))}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({ item: { gap: space.xs, marginTop: space.sm } });
