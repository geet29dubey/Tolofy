import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, Chip, ChoiceRow, LanguageToggle, Screen, TextField } from '@/components/ui';
import { activeMaterials } from '@/features/catalogue/seed';
import { HomeGate } from '@/features/home/HomeGate';
import { useHomeMutation, useHouseholdMe, useMyPickups } from '@/features/home/hooks';
import { PAYOUT_MODES, type HouseholdAddress, type HouseholdMe, type PayoutMode } from '@/features/home/types';
import { UseLocationButton } from '@/features/location/UseLocationButton';
import { tDynamic } from '@/i18n/dynamic';
import { confirmAsync } from '@/lib/dialog';
import { formatDate, formatINR, formatIndianPhone } from '@/lib/format';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

/** The household's own details: name, number, addresses, materials, how they are paid, language. */
export default function HouseholdProfile() {
  return <HomeGate><Inner /></HomeGate>;
}

function Inner() {
  const { t } = useTranslation();
  const p = useTheme();
  const me = useHouseholdMe();
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('household.profile.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      {me.error ? <AppText color={p.errorText}>{`⚠ ${me.error.message}`}</AppText> : null}
      {me.data ? (
        <>
          <NameCard me={me.data} />
          <AddressesCard me={me.data} />
          <MaterialsCard me={me.data} />
          <PaymentsCard me={me.data} />
        </>
      ) : null}
      <Card>
        <AppText variant="title">{t('household.profile.language')}</AppText>
        <LanguageToggle onDark={false} />
      </Card>
      <Button variant="secondary" icon="settings-outline" label={t('household.profile.more')} onPress={() => router.push('/settings')} testID="hh-profile-settings" />
    </Screen>
  );
}

function NameCard({ me }: { me: HouseholdMe }) {
  const { t } = useTranslation();
  const p = useTheme();
  const phone = useSessionStore((s) => s.phone);
  const [name, setName] = useState(me.displayName);
  const save = useHomeMutation((api, _: void) => api.updateProfile({ displayName: name.trim() }));
  const changed = name.trim() !== me.displayName;
  return (
    <Card testID="hh-profile-name-card">
      <TextField testID="hh-profile-name" label={t('household.profile.name')} value={name} onChangeText={setName} autoCapitalize="words" maxLength={60} />
      {changed ? <Button label={t('household.profile.save')} disabled={name.trim().length < 2} loading={save.isPending} onPress={() => save.mutate()} testID="hh-profile-name-save" /> : null}
      {save.isSuccess && !changed ? <AppText variant="secondary">{t('household.profile.saved')}</AppText> : null}
      {save.error ? <AppText color={p.errorText}>{`⚠ ${save.error.message}`}</AppText> : null}
      {phone ? (
        <>
          <AppText variant="bodyStrong">{t('household.profile.phone')}</AppText>
          <AppText testID="hh-profile-phone">{formatIndianPhone(phone)}</AppText>
          <AppText variant="secondary">{t('household.profile.phoneNote')}</AppText>
        </>
      ) : null}
    </Card>
  );
}

function AddressesCard({ me }: { me: HouseholdMe }) {
  const { t } = useTranslation();
  const p = useTheme();
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const remove = useHomeMutation((api, id: string) => api.removeAddress(id));
  return (
    <Card testID="hh-profile-addresses">
      <AppText variant="title">{t('household.profile.addresses')}</AppText>
      {me.addresses.map((a, i) => editing === a.id ? (
        <AddressForm key={a.id} initial={a} onDone={() => setEditing(null)} />
      ) : (
        <View key={a.id} style={styles.address} testID={`hh-address-${i}`}>
          <AppText variant="bodyStrong">{a.label}</AppText>
          <AppText>{a.address}</AppText>
          <AppText variant="secondary">{`${a.locality} · ${a.pincode}`}</AppText>
          {a.busy ? <AppText variant="secondary">{t('household.profile.busy')}</AppText> : (
            <View style={styles.row}>
              <View style={styles.flex}><Button variant="secondary" icon="create-outline" label={t('household.profile.edit')} onPress={() => setEditing(a.id)} testID={`hh-address-edit-${i}`} /></View>
              {me.addresses.length > 1 ? (
                <View style={styles.flex}><Button variant="secondary" icon="trash-outline" label={t('household.profile.remove')} testID={`hh-address-remove-${i}`}
                  onPress={async () => { if (await confirmAsync({ title: t('household.profile.removeConfirm'), confirmLabel: t('household.profile.remove'), cancelLabel: t('household.profile.cancel'), destructive: true })) remove.mutate(a.id); }} /></View>
              ) : null}
            </View>
          )}
        </View>
      ))}
      {remove.error ? <AppText color={p.errorText}>{`⚠ ${remove.error.message}`}</AppText> : null}
      {editing === 'new' ? <AddressForm initial={null} onDone={() => setEditing(null)} />
        : me.addresses.length < 5 && editing === null ? <Button variant="secondary" icon="add" label={t('household.profile.addAddress')} onPress={() => setEditing('new')} testID="hh-address-add" /> : null}
    </Card>
  );
}

function AddressForm({ initial, onDone }: { initial: HouseholdAddress | null; onDone: () => void }) {
  const { t } = useTranslation();
  const p = useTheme();
  const [label, setLabel] = useState(initial?.label ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [pincode, setPincode] = useState(initial?.pincode ?? '');
  const [locality, setLocality] = useState(initial?.locality ?? '');
  const [pin, setPin] = useState(initial?.pin ?? null);
  const save = useHomeMutation((api, _: void) => api.saveAddress(initial?.id ?? null, { label: label.trim() || null, address: address.trim(), pincode, locality: locality.trim(), pin }));
  const valid = address.trim().length >= 5 && /^[1-9]\d{5}$/.test(pincode) && locality.trim().length >= 2;
  return (
    <View style={styles.form} testID="hh-address-form">
      {!initial ? <AppText variant="bodyStrong">{t('household.profile.newAddress')}</AppText> : null}
      <TextField testID="hh-address-label" label={t('household.profile.label')} value={label} onChangeText={setLabel} maxLength={30} />
      <UseLocationButton testID="hh-address-location" onPlace={(pl) => {
        if (pl.line) setAddress(pl.line);
        if (pl.pincode) setPincode(pl.pincode);
        if (pl.locality) setLocality(pl.locality);
        if (pl.pin) setPin(pl.pin);
      }} />
      <TextField testID="hh-address-text" label={t('household.address')} value={address} onChangeText={setAddress} multiline />
      <TextField testID="hh-address-pincode" label={t('household.pincode')} value={pincode} onChangeText={(v) => setPincode(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} />
      <TextField testID="hh-address-locality" label={t('household.locality')} value={locality} onChangeText={setLocality} />
      <View style={styles.row}>
        <View style={styles.flex}><Button label={t('household.profile.save')} disabled={!valid} loading={save.isPending} onPress={() => save.mutate(undefined, { onSuccess: onDone })} testID="hh-address-save" /></View>
        <View style={styles.flex}><Button variant="secondary" label={t('household.profile.cancel')} onPress={onDone} /></View>
      </View>
      {save.error ? <AppText color={p.errorText}>{`⚠ ${save.error.message}`}</AppText> : null}
    </View>
  );
}

function MaterialsCard({ me }: { me: HouseholdMe }) {
  const { t } = useTranslation();
  const p = useTheme();
  const save = useHomeMutation((api, materials: string[]) => api.updateProfile({ materials }));
  const current = save.isPending && save.variables ? save.variables : me.materials;
  const toggle = (m: string) => save.mutate(current.includes(m) ? current.filter((x) => x !== m) : [...current, m]);
  return (
    <Card>
      <AppText variant="title">{t('household.profile.materials')}</AppText>
      <View style={styles.chips}>
        {activeMaterials().map((m) => <Chip key={m.id} label={tDynamic(t, m.labelKey)} selected={current.includes(m.id)} onPress={() => toggle(m.id)} testID={`hh-profile-mat-${m.id}`} />)}
      </View>
      {save.error ? <AppText color={p.errorText}>{`⚠ ${save.error.message}`}</AppText> : null}
    </Card>
  );
}

function PaymentsCard({ me }: { me: HouseholdMe }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const pickups = useMyPickups();
  const [mode, setMode] = useState<PayoutMode>(me.payoutMode);
  const [upi, setUpi] = useState(me.upiId ?? '');
  // The server stores UPI IDs trimmed and in lower case; compare the same way.
  const upiNorm = upi.trim().toLowerCase() || null;
  const save = useHomeMutation((api, _: void) => api.updateProfile({ payoutMode: mode, upiId: upiNorm }));
  const changed = mode !== me.payoutMode || upiNorm !== (me.upiId ?? null);
  const paid = (pickups.data ?? []).filter((x) => x.receipt);
  const total = paid.reduce((a, x) => a + (x.receipt?.paidPaise ?? 0), 0);
  return (
    <Card testID="hh-profile-payments">
      <AppText variant="title">{t('household.profile.payments')}</AppText>
      <AppText variant="bodyStrong">{t('household.profile.payoutTitle')}</AppText>
      <ChoiceRow options={PAYOUT_MODES} value={mode} onChange={setMode} label={(m) => tDynamic(t, `household.profile.payout.${m}`)} testIDPrefix="hh-payout" />
      {mode !== 'cash' ? (
        <>
          <TextField testID="hh-upi" label={t('household.profile.upi')} value={upi} onChangeText={setUpi} autoCapitalize="none" keyboardType="email-address" maxLength={100} />
          <AppText variant="secondary">{t('household.profile.upiHint')}</AppText>
        </>
      ) : null}
      {changed ? <Button label={t('household.profile.save')} loading={save.isPending} onPress={() => save.mutate()} testID="hh-payout-save" /> : null}
      {save.isSuccess && !changed ? <AppText variant="secondary" testID="hh-payout-saved">{t('household.profile.saved')}</AppText> : null}
      {save.error ? <AppText color={p.errorText}>{`⚠ ${save.error.message}`}</AppText> : null}

      <AppText variant="bodyStrong">{t('household.profile.received')}</AppText>
      {paid.length === 0 ? <AppText variant="secondary">{t('household.profile.noReceived')}</AppText> : (
        <>
          <AppText testID="hh-received-total">{t('household.profile.receivedTotal', { amount: formatINR(total / 100), n: paid.length })}</AppText>
          {paid.map((x) => (
            <Card key={x.id} onPress={() => router.push(`/household/pickup/${x.id}`)}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <AppText>{formatDate(x.receipt!.createdAt, lang)}</AppText>
                  <AppText variant="secondary">{`${x.receipt!.paymentMode === 'upi' ? 'UPI' : t('ledger.modes.cash')} · ${x.receipt!.receiptNo}`}</AppText>
                </View>
                <AmountText value={x.receipt!.paidPaise / 100} size="md" />
              </View>
            </Card>
          ))}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  address: { gap: 2, paddingVertical: space.sm },
  form: { gap: space.sm, paddingVertical: space.sm },
});
