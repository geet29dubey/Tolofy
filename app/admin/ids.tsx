import { useState } from 'react';
import { ActivityIndicator, Image, Linking, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, StatusChip, TextField } from '@/components/ui';
import { AdminGate, errText } from '@/features/admin/AdminGate';
import { adminApi, useAdminMutation, useAdminVerifications, useIdPhoto, type PendingId } from '@/features/admin/api';
import { formatDateTime, formatIndianPhone } from '@/lib/format';
import { radius, space, useTheme } from '@/theme';

/** ID proofs waiting for a person to look at them, oldest first, plus the last few decisions. */
export default function AdminIds() {
  const { t, i18n } = useTranslation();
  const p = useTheme();
  const q = useAdminVerifications();
  const lang = i18n.language === 'hi' ? 'hi' : 'en';
  return (
    <AdminGate title={t('admin.ids')}>
      <AppText variant="secondary">{t('admin.checklist')}</AppText>
      {q.isLoading ? <ActivityIndicator color={p.primary} /> : null}
      {q.error ? <AppText color={p.errorText}>{errText(q.error)}</AppText> : null}
      {q.data && q.data.pending.length === 0 ? <AppText testID="admin-ids-empty">{t('admin.noPending')}</AppText> : null}
      {q.data?.pending.map((v) => <PendingCard key={v.id} v={v} />)}
      {q.data && q.data.recent.length > 0 ? (
        <Card>
          <AppText variant="title">{t('admin.recent')}</AppText>
          {q.data.recent.map((r) => (
            <View key={r.id} style={styles.recent}>
              <AppText variant="bodyStrong">{r.business}</AppText>
              <StatusChip status={r.status === 'approved' ? 'verified' : 'dispute'} word={t(`admin.status.${r.status}`)} />
              <AppText variant="secondary">{`${formatDateTime(r.reviewedAt, lang)}${r.reviewNote ? ` · ${r.reviewNote}` : ''}`}</AppText>
            </View>
          ))}
        </Card>
      ) : null}
    </AdminGate>
  );
}

function PendingCard({ v }: { v: PendingId }) {
  const { t, i18n } = useTranslation();
  const p = useTheme();
  const lang = i18n.language === 'hi' ? 'hi' : 'en';
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const review = useAdminMutation((x: { approve: boolean; note: string | null }) => adminApi.review(v.id, x.approve, x.note));
  return (
    <Card testID={`admin-id-${v.id}`}>
      <AppText variant="title">{v.business}</AppText>
      <AppText>{t('admin.sentBy', { name: v.collectorName ?? '—', phone: v.phone ? formatIndianPhone(v.phone) : '—' })}</AppText>
      <AppText variant="secondary">{t('admin.place', { area: v.area, pincode: v.pincode })}</AppText>
      <AppText variant="secondary">{t('admin.sentAt', { date: formatDateTime(v.submittedAt, lang) })}</AppText>
      {v.idType ? <AppText variant="bodyStrong">{t(`trust.verify.types.${v.idType}`)}</AppText> : null}
      {v.earlierRejections > 0 ? <StatusChip status="pending" word={t('admin.rejectedBefore', { n: v.earlierRejections })} /> : null}
      <Photo label={t('admin.front')} path={v.frontPath} />
      {v.backPath ? <Photo label={t('admin.back')} path={v.backPath} /> : null}
      {rejecting ? (
        <>
          <TextField label={t('admin.rejectReason')} value={reason} onChangeText={setReason} maxLength={200} multiline testID="admin-reject-reason" />
          <Button variant="danger" label={t('admin.rejectSend')} disabled={reason.trim().length < 3} loading={review.isPending}
            onPress={() => review.mutate({ approve: false, note: reason.trim() })} testID="admin-reject-send" />
          <Button variant="secondary" label={t('admin.cancel')} onPress={() => setRejecting(false)} />
        </>
      ) : (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button label={t('admin.approve')} loading={review.isPending} onPress={() => review.mutate({ approve: true, note: null })} testID="admin-approve" />
          </View>
          <View style={styles.flex}>
            <Button variant="secondary" label={t('admin.reject')} onPress={() => setRejecting(true)} testID="admin-reject" />
          </View>
        </View>
      )}
      {review.error ? <AppText color={p.errorText}>{errText(review.error)}</AppText> : null}
    </Card>
  );
}

function Photo({ label, path }: { label: string; path: string }) {
  const { t } = useTranslation();
  const p = useTheme();
  const url = useIdPhoto(path);
  return (
    <View style={styles.photoWrap}>
      <AppText variant="bodyStrong">{label}</AppText>
      {url.isLoading ? <ActivityIndicator color={p.primary} /> : null}
      {url.data ? (
        <>
          <Image source={{ uri: url.data }} style={[styles.photo, { backgroundColor: p.surfaceAlt }]} resizeMode="contain" accessibilityLabel={label} />
          <Button variant="secondary" icon="open-outline" label={t('admin.openPhoto')} onPress={() => Linking.openURL(url.data!)} />
        </>
      ) : !url.isLoading ? <AppText color={p.errorText}>{t('admin.photoMissing')}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  recent: { gap: space.xs, marginTop: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
  photoWrap: { gap: space.xs },
  photo: { width: '100%', height: 240, borderRadius: radius.md },
});
