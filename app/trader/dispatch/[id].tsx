import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Checkbox, Screen, TextField } from '@/components/ui';
import { useLoad, useTraderMutation } from '@/features/trader/hooks';
import { formatRate, formatTonnesOrKg } from '@/lib/format';
import { useTheme } from '@/theme';

/** Dispatch manifest: only after the buyer's demand has been reconfirmed today. */
export default function Dispatch() {
  const { t } = useTranslation();
  const p = useTheme();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const load = useLoad(id);
  const [vehicle, setVehicle] = useState('');
  const [driver, setDriver] = useState('');
  const [reconfirmed, setReconfirmed] = useState(false);
  const [note, setNote] = useState('');
  const [key] = useState(() => randomUUID());
  const create = useTraderMutation((api, _: void) =>
    api.createManifest(id, { vehicleNo: vehicle.trim(), driverName: driver.trim() || null, buyerReconfirmed: reconfirmed, note: note.trim() || null }, key));
  const total = (load.data?.allocations ?? []).reduce((a, l) => a + l.kg, 0);
  const vehicleOk = /^[A-Za-z0-9 -]{4,15}$/.test(vehicle.trim());

  return (
    <Screen topInset={false} footer={<Button icon="car" label={t('trader.dispatch.create')} disabled={!reconfirmed || !vehicleOk} loading={create.isPending} testID="manifest-create"
      onPress={() => create.mutate(undefined, { onSuccess: () => router.replace(`/trader/load/${id}`) })} />}>
      <Stack.Screen options={{ headerShown: true, title: t('trader.dispatch.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <Card>
        <AppText variant="title">{t('trader.dispatch.lots')}</AppText>
        {load.data?.allocations.map((a) => (
          <AppText key={a.id}>{`${a.supplierName} · ${formatTonnesOrKg(a.kg)} · ${formatRate(a.ratePaise / 100)}`}</AppText>
        ))}
        <AppText variant="bodyStrong">{formatTonnesOrKg(total)}</AppText>
      </Card>
      <TextField testID="manifest-vehicle" label={t('trader.dispatch.vehicle')} value={vehicle} onChangeText={setVehicle} autoCapitalize="characters" maxLength={15} />
      <TextField label={t('trader.dispatch.driver')} value={driver} onChangeText={setDriver} />
      <Checkbox testID="manifest-reconfirm" label={t('trader.dispatch.reconfirm')} checked={reconfirmed} onChange={setReconfirmed} />
      {reconfirmed ? <TextField label={t('trader.dispatch.reconfirmNote')} value={note} onChangeText={setNote} /> : <AppText variant="secondary">{t('trader.dispatch.needReconfirm')}</AppText>}
      {create.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${create.error.message}`}</AppText> : null}
    </Screen>
  );
}
