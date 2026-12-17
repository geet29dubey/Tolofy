import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, ChoiceRow, Screen, TextField } from '@/components/ui';
import { useLedger, useRemoveCustomer, useUpsertCustomer } from '@/features/ledger/hooks';
import { confirmAsync } from '@/lib/dialog';
import type { Customer } from '@/features/ledger/types';
import { tDynamic } from '@/i18n/dynamic';
import { normaliseIndianMobile } from '@/lib/format';
import { useTheme } from '@/theme';

export default function EditCustomer() {
  const { t } = useTranslation();
  const p = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { customers } = useLedger();
  const existing = customers.find((c) => c.id === id);
  const [name, setName] = useState(existing?.name ?? '');
  const [phone, setPhone] = useState(existing?.phone?.replace('+91', '') ?? '');
  const [kind, setKind] = useState<Customer['kind']>(existing?.kind ?? 'both');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [tried, setTried] = useState(false);
  const save = useUpsertCustomer();
  const remove = useRemoveCustomer();

  const onRemove = async () => {
    if (!existing) return;
    const ok = await confirmAsync({
      title: t('customers.removeTitle', { name: existing.name }),
      message: t('customers.removeBody'),
      confirmLabel: t('customers.remove'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    await remove.mutateAsync(existing.id);
    router.back();
  };

  const phoneOk = phone.trim() === '' || normaliseIndianMobile(phone) !== null;
  const nameOk = name.trim().length > 0;

  const onSave = async () => {
    setTried(true);
    if (!nameOk || !phoneOk) return;
    await save.mutateAsync({ id: existing?.id, name, phone: phone.trim() ? normaliseIndianMobile(phone) : null, kind, notes: notes.trim() || null });
    router.back();
  };

  return (
    <Screen topInset={false} footer={<Button label={t('customers.save')} onPress={onSave} loading={save.isPending} testID="customer-save" />}>
      <Stack.Screen options={{ headerShown: true, title: existing ? t('customers.edit') : t('customers.add'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <TextField testID="customer-name" label={t('ledger.name')} value={name} onChangeText={setName} autoCapitalize="words" error={tried && !nameOk ? t('ledger.nameRequired') : undefined} />
      <TextField testID="customer-phone" label={t('ledger.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" prefix="+91" maxLength={14} error={tried && !phoneOk ? t('auth.invalidPhone') : undefined} />
      <AppText variant="bodyStrong">{t('customers.kind')}</AppText>
      <ChoiceRow options={['supplier', 'buyer', 'both'] as const} value={kind} onChange={setKind} label={(k) => tDynamic(t, `customers.kinds.${k}`)} />
      <TextField label={t('customers.notes')} value={notes} onChangeText={setNotes} multiline />
      <AppText variant="secondary">{t('customers.private')}</AppText>
      {existing ? (
        <Button variant="danger" icon="trash-outline" label={t('customers.remove')} onPress={onRemove} loading={remove.isPending} testID="customer-remove" />
      ) : null}
    </Screen>
  );
}
