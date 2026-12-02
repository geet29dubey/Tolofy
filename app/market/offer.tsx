import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, ChoiceRow, NumberPad, PadField, Screen } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { useLedger } from '@/features/ledger/hooks';
import { istDateAhead } from '@/features/market/compute';
import { useMarketMutation } from '@/features/market/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { space, useTheme } from '@/theme';

/** Make an offer on a requirement, or (without one) share stock as available. Neither is a sale. */
export default function OfferScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const { requirement, grade = 'gatta' } = useLocalSearchParams<{ requirement?: string; grade?: string }>();
  const { stock } = useLedger();
  const onHand = stock.find((s) => s.gradeCode === grade)?.onHandTenths ?? 0;
  const [qty, setQty] = useState(onHand > 0 ? String(onHand / 10) : '');
  const [rate, setRate] = useState('');
  const [pad, setPad] = useState<'qty' | 'rate'>('qty');
  const [day, setDay] = useState<'0' | '1' | '2' | '3'>('1');
  const [key] = useState(() => randomUUID());
  const send = useMarketMutation((api, _: void) =>
    api.makeOffer(
      { requirementId: requirement ?? null, gradeCode: grade, qtyKg: Number(qty), netRatePaise: rate === '' ? null : Math.round(Number(rate) * 100), collectionDate: istDateAhead(Number(day)) },
      key,
    ),
  );
  const isListing = !requirement;
  const valid = Number(qty) > 0 && (isListing || rate !== '');

  return (
    <Screen
      topInset={false}
      footer={
        <Button label={isListing ? t('market.publish') : t('market.sendOffer')} disabled={!valid} loading={send.isPending} testID="offer-send"
          onPress={() => send.mutate(undefined, { onSuccess: () => router.back() })} />
      }
    >
      <Stack.Screen options={{ headerShown: true, title: isListing ? t('market.listTitle') : t('market.offerTitle'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText variant="heading">{gradeLabel(t, grade)}</AppText>
      <Card>
        <View style={styles.row}>
          <PadField testID="offer-qty" label={t('market.qty')} value={qty} suffix="kg" active={pad === 'qty'} onPress={() => setPad('qty')} />
          <PadField testID="offer-rate" label={isListing ? t('market.rateOptional') : t('market.netRate')} value={rate} prefix="₹" active={pad === 'rate'} onPress={() => setPad('rate')} />
        </View>
        <NumberPad value={pad === 'qty' ? qty : rate} onChange={pad === 'qty' ? setQty : setRate} decimals={pad === 'qty' ? 1 : 2} />
        {rate !== '' && Number(qty) > 0 ? <AmountText value={(Number(qty) * Number(rate))} size="md" /> : null}
      </Card>
      <Card>
        <AppText variant="bodyStrong">{t('market.collection')}</AppText>
        <ChoiceRow options={['0', '1', '2', '3'] as const} value={day} onChange={setDay} label={(d) => tDynamic(t, `market.days.${d}`)} />
      </Card>
      <AppText variant="secondary">{isListing ? t('market.listNote') : t('market.notASale')}</AppText>
      {send.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${send.error.message}`}</AppText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md } });
