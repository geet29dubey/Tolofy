import { useState } from 'react';
import { router, Stack } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, ChoiceRow, MaterialPicker, Screen, TextField } from '@/components/ui';
import { useMarketMutation } from '@/features/market/hooks';
import { UseLocationButton } from '@/features/location/UseLocationButton';
import type { FreightTerms } from '@/features/market/types';
import { tDynamic } from '@/i18n/dynamic';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

const num = (v: string) => v.replace(/[^\d.]/g, '');

export default function PostRequirement() {
  const { t } = useTranslation();
  const p = useTheme();
  const profile = useSessionStore((s) => s.profile);
  const [grade, setGrade] = useState<string[]>([]);
  const [minLot, setMinLot] = useState('');
  const [maxLot, setMaxLot] = useState('');
  const [target, setTarget] = useState('');
  const [rate, setRate] = useState('');
  const [terms, setTerms] = useState('');
  const [moisture, setMoisture] = useState('');
  const [freight, setFreight] = useState<FreightTerms>('buyer_pays');
  const [days, setDays] = useState('15');
  const [pincode, setPincode] = useState(profile?.pincode ?? '');
  const [area, setArea] = useState(profile?.area ?? '');
  const [tried, setTried] = useState(false);
  const [key] = useState(() => randomUUID());

  const errs = {
    grade: grade.length === 0,
    minLot: !(Number(minLot) > 0),
    maxLot: !(Number(maxLot) >= Number(minLot)) || maxLot === '',
    target: !(Number(target) >= Number(minLot)) || target === '',
    terms: terms.trim().length < 3,
    days: !(Number(days) >= 0 && Number(days) <= 120) || days === '',
    pincode: !/^[1-9]\d{5}$/.test(pincode),
    area: area.trim().length < 2,
  };
  const valid = !Object.values(errs).some(Boolean);
  const e = (k: keyof typeof errs) => (tried && errs[k] ? t('market.invalid') : undefined);

  const post = useMarketMutation((api, _: void) =>
    api.postRequirement(
      {
        gradeCode: grade[0]!, minLotKg: Number(minLot), maxLotKg: Number(maxLot), targetKg: Number(target),
        indicativeRatePaise: rate === '' ? null : Math.round(Number(rate) * 100), acceptanceTerms: terms.trim(),
        maxMoisturePct: moisture === '' ? null : Number(moisture), freightTerms: freight, paymentDays: Number(days),
        deliveryPincode: pincode, deliveryArea: area.trim(),
      },
      key,
    ),
  );

  return (
    <Screen
      topInset={false}
      footer={<Button label={t('market.postSave')} loading={post.isPending} testID="post-save"
        onPress={() => { setTried(true); if (valid) post.mutate(undefined, { onSuccess: () => router.back() }); }} />}
    >
      <Stack.Screen options={{ headerShown: true, title: t('market.postTitle'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <Card>
        <MaterialPicker selected={grade} onChange={setGrade} multiple={false} />
        {tried && errs.grade ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${t('ledger.gradeRequired')}`}</AppText> : null}
      </Card>
      <TextField testID="post-min" label={t('market.minLot')} value={minLot} onChangeText={(v) => setMinLot(num(v))} keyboardType="decimal-pad" error={e('minLot')} />
      <TextField testID="post-max" label={t('market.maxLot')} value={maxLot} onChangeText={(v) => setMaxLot(num(v))} keyboardType="decimal-pad" error={e('maxLot')} />
      <TextField testID="post-target" label={t('market.targetKg')} value={target} onChangeText={(v) => setTarget(num(v))} keyboardType="decimal-pad" error={e('target')} />
      <TextField testID="post-rate" label={t('market.indicativeRate')} value={rate} onChangeText={(v) => setRate(num(v))} prefix="₹" keyboardType="decimal-pad" />
      <TextField testID="post-terms" label={t('market.acceptanceTerms')} placeholder={t('market.acceptanceHint')} value={terms} onChangeText={setTerms} multiline maxLength={500} error={e('terms')} />
      <TextField label={t('market.maxMoisture')} value={moisture} onChangeText={(v) => setMoisture(num(v))} keyboardType="decimal-pad" />
      <AppText variant="bodyStrong">{t('market.freightTerms')}</AppText>
      <ChoiceRow options={['buyer_pays', 'seller_pays', 'shared'] as const} value={freight} onChange={setFreight} label={(f) => tDynamic(t, `market.freight.${f}`)} />
      <TextField label={t('market.payment')} value={days} onChangeText={(v) => setDays(v.replace(/\D/g, ''))} keyboardType="number-pad" error={e('days')} />
      <UseLocationButton testID="post-use-location" onPlace={(pl) => {
        if (pl.pincode) setPincode(pl.pincode);
        const a = pl.locality ?? pl.city;
        if (a) setArea(a);
      }} />
      <TextField label={t('market.deliveryPincode')} value={pincode} onChangeText={(v) => setPincode(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} error={e('pincode')} />
      <TextField label={t('market.deliveryArea')} value={area} onChangeText={setArea} error={e('area')} />
      <AppText variant="secondary">{t('market.postNote')}</AppText>
      {post.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${post.error.message}`}</AppText> : null}
    </Screen>
  );
}
