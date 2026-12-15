import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Checkbox, ChoiceRow, StatusChip } from '@/components/ui';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate } from '@/lib/format';
import { space, useTheme } from '@/theme';
import { pickAndUploadPhoto } from './evidence';
import { useTrustApi, useTrustMutation, useVerifications } from './hooks';
import { ID_TYPES, type IdType } from './types';

const TONE = { approved: 'verified', submitted: 'pending', rejected: 'dispute' } as const;

/** Upload an ID for Tolofy staff to check. Households only ever see the resulting "Verified" badge. */
export function VerifyIdCard() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const api = useTrustApi();
  const q = useVerifications();
  const last = q.data?.find((v) => v.kind === 'id_proof') ?? null;
  const [again, setAgain] = useState(false);
  const [idType, setIdType] = useState<IdType | null>(null);
  const [front, setFront] = useState<string | null>(null);
  const [back, setBack] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [uploading, setUploading] = useState<'front' | 'back' | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const send = useTrustMutation((a, _: void) => a.submitVerification({ idType: idType!, frontPath: front!, backPath: back }));
  const showForm = !last || (last.status === 'rejected' && again);

  const pick = async (side: 'front' | 'back', camera: boolean) => {
    setUploadErr(null);
    setUploading(side);
    try {
      const path = await pickAndUploadPhoto(camera, 'id-proof');
      if (path) (side === 'front' ? setFront : setBack)(path);
    } catch (e) {
      setUploadErr((e as Error).message);
    } finally {
      setUploading(null);
    }
  };
  const photoRow = (side: 'front' | 'back') => {
    const have = side === 'front' ? front : back;
    return (
      <View style={styles.gap}>
        <AppText variant="bodyStrong">{t(side === 'front' ? 'trust.verify.front' : 'trust.verify.back')}</AppText>
        {have ? <StatusChip status="verified" word={t('trust.verify.added')} testID={`verify-${side}-added`} /> : null}
        <View style={styles.row}>
          {Platform.OS !== 'web' ? (
            <View style={styles.flex}><Button variant="secondary" icon="camera" label={t('trust.verify.takePhoto')} loading={uploading === side}
              onPress={() => pick(side, true)} testID={`verify-${side}-camera`} /></View>
          ) : null}
          <View style={styles.flex}><Button variant="secondary" icon="image-outline" label={t('trust.verify.choosePhoto')} loading={uploading === side}
            onPress={() => pick(side, false)} testID={`verify-${side}-choose`} /></View>
        </View>
      </View>
    );
  };

  return (
    <Card testID="verify-id">
      <AppText variant="title">{t('trust.verify.title')}</AppText>
      <StatusChip status={last ? TONE[last.status] : 'private'} word={tDynamic(t, `trust.verify.status.${last?.status ?? 'none'}`)} testID="verify-status" />
      {last ? <AppText variant="secondary">{t('trust.verify.sentOn', { date: formatDate(last.submittedAt, lang) })}</AppText> : null}
      {last?.status === 'rejected' && last.reviewNote ? <AppText variant="bodyStrong" testID="verify-reason">{t('trust.verify.reason', { reason: last.reviewNote })}</AppText> : null}
      {last?.status === 'rejected' && !again ? <Button label={t('trust.verify.tryAgain')} onPress={() => setAgain(true)} testID="verify-again" /> : null}
      {api.isSample ? <AppText variant="secondary">{t('trust.verify.sample')}</AppText> : null}

      {showForm ? (
        <>
          <AppText variant="secondary">{t('trust.verify.why')}</AppText>
          <AppText variant="bodyStrong">{t('trust.verify.type')}</AppText>
          <ChoiceRow options={ID_TYPES} value={idType} onChange={setIdType} label={(v) => tDynamic(t, `trust.verify.types.${v}`)} testIDPrefix="verify-type" />
          {idType === 'aadhaar_masked' ? <AppText variant="secondary">{t('trust.verify.aadhaarNote')}</AppText> : null}
          {photoRow('front')}
          {photoRow('back')}
          {uploadErr ? <AppText color={p.errorText}>{`⚠ ${uploadErr}`}</AppText> : null}
          <Checkbox testID="verify-consent" label={t('trust.verify.consent')} checked={consent} onChange={setConsent} />
          <Button label={t('trust.verify.send')} disabled={!idType || !front || !consent} loading={send.isPending} testID="verify-send"
            onPress={() => send.mutate(undefined, { onSuccess: () => { setAgain(false); setFront(null); setBack(null); setConsent(false); } })} />
          {send.error ? <AppText color={p.errorText}>{`⚠ ${/owner or a manager/.test(send.error.message) ? t('trust.verify.ownerOnly') : send.error.message}`}</AppText> : null}
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
  gap: { gap: space.sm },
});
