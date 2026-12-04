import { useState } from 'react';
import { router, Stack } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Chip, MaterialPicker, Screen, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { istDateAhead } from '@/features/market/compute';
import { useMarketRequirements } from '@/features/market/hooks';
import { isSubscriptionError, NeedsTrader } from '@/features/trader/components';
import { useTraderMutation } from '@/features/trader/hooks';
import { formatRate, formatTonnesOrKg } from '@/lib/format';
import { useTheme } from '@/theme';

const num = (v: string) => v.replace(/[^\d.]/g, '');

export default function NewPool() {
  const { t } = useTranslation();
  const p = useTheme();
  const reqs = useMarketRequirements();
  const [reqId, setReqId] = useState<string | null>(null);
  const [grade, setGrade] = useState<string[]>([]);
  const [buyer, setBuyer] = useState('');
  const [rate, setRate] = useState('');
  const [days, setDays] = useState('15');
  const [target, setTarget] = useState('10000');
  const [dayAhead, setDayAhead] = useState(5);
  const [key] = useState(() => randomUUID());

  const pick = (id: string) => {
    const r = reqs.data?.find((x) => x.id === id);
    if (!r) return;
    setReqId(id);
    setGrade([r.gradeCode]);
    setBuyer(r.buyerName);
    setRate(r.indicativeRatePaise != null ? String(r.indicativeRatePaise / 100) : '');
    setDays(String(r.paymentDays));
    setTarget(String(r.targetKg));
  };

  const create = useTraderMutation((api, _: void) =>
    api.createPool({
      requirementId: reqId, gradeCode: grade[0]!, targetKg: Number(target), consolidationDate: istDateAhead(dayAhead),
      buyerName: buyer.trim() || null, buyerRatePaise: rate === '' ? null : Math.round(Number(rate) * 100), buyerPaymentDays: days === '' ? null : Number(days),
    }, key),
  );
  const valid = grade.length === 1 && Number(target) > 0;

  return (
    <Screen topInset={false} footer={<Button label={t('trader.pools.create')} disabled={!valid} loading={create.isPending} testID="pool-create"
      onPress={() => create.mutate(undefined, { onSuccess: (id) => router.replace(`/trader/pool/${id}`) })} />}>
      <Stack.Screen options={{ headerShown: true, title: t('trader.pools.new'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      {reqs.data?.length ? (
        <Card>
          <AppText variant="title">{t('trader.pools.fromRequirement')}</AppText>
          {reqs.data.map((r) => (
            <Chip key={r.id} selected={reqId === r.id} onPress={() => pick(r.id)} testID={`from-req-${r.buyerName}`}
              label={`${gradeLabel(t, r.gradeCode)} · ${r.buyerName} · ${formatTonnesOrKg(r.targetKg)}${r.indicativeRatePaise != null ? ` · ${formatRate(r.indicativeRatePaise / 100)}` : ''}`} />
          ))}
        </Card>
      ) : null}
      <AppText variant="title">{t('trader.pools.manual')}</AppText>
      <MaterialPicker selected={grade} onChange={(g) => { setGrade(g); setReqId(null); }} multiple={false} />
      <TextField testID="pool-buyer" label={t('trader.pools.buyer')} value={buyer} onChangeText={setBuyer} />
      <TextField testID="pool-rate" label={t('trader.pools.buyerRate')} value={rate} onChangeText={(v) => setRate(num(v))} prefix="₹" keyboardType="decimal-pad" />
      <TextField label={t('trader.pools.buyerDays')} value={days} onChangeText={(v) => setDays(v.replace(/\D/g, ''))} keyboardType="number-pad" />
      <TextField testID="pool-target" label={t('trader.pools.target')} value={target} onChangeText={(v) => setTarget(num(v))} keyboardType="decimal-pad" />
      <AppText variant="bodyStrong">{`${t('trader.pools.loadDay')}: ${istDateAhead(dayAhead)}`}</AppText>
      <Card>
        {[2, 3, 5, 7].map((d) => <Chip key={d} label={`+${d}`} selected={dayAhead === d} onPress={() => setDayAhead(d)} />)}
      </Card>
      {isSubscriptionError(create.error) ? <NeedsTrader /> : create.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${create.error.message}`}</AppText> : null}
    </Screen>
  );
}
