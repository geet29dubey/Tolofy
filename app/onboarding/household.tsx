import { useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Chip, Screen, TextField } from '@/components/ui';
import { View } from 'react-native';
import { activeMaterials } from '@/features/catalogue/seed';
import { tDynamic } from '@/i18n/dynamic';
import { HomeGate } from '@/features/home/HomeGate';
import { useHomeMutation } from '@/features/home/hooks';
import { UseLocationButton } from '@/features/location/UseLocationButton';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

export default function HouseholdSetup() {
  const { t } = useTranslation();
  const p = useTheme();
  const markReady = useSessionStore((s) => s.markHouseholdReady);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [locality, setLocality] = useState('');
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [materials, setMaterials] = useState<string[]>([]);
  const toggle = (m: string) => setMaterials(materials.includes(m) ? materials.filter((x) => x !== m) : [...materials, m]);
  const save = useHomeMutation((api, _: void) => api.setup({ displayName: name.trim(), address: address.trim(), pincode, locality: locality.trim(), pin, materials }));
  const valid = name.trim().length >= 2 && address.trim().length >= 5 && /^[1-9]\d{5}$/.test(pincode) && locality.trim().length >= 2;
  return (
    <HomeGate>
      <Screen footer={<Button label={t('household.save')} disabled={!valid} loading={save.isPending} testID="household-save"
        onPress={() => save.mutate(undefined, { onSuccess: () => { markReady(); router.replace('/household'); } })} />}>
        <BilingualLabel i18nKey="household.setupTitle" variant="heading" />
        <TextField testID="hh-name" label={t('household.name')} value={name} onChangeText={setName} autoCapitalize="words" />
        <UseLocationButton testID="hh-use-location" onPlace={(pl) => {
          if (pl.line) setAddress(pl.line);
          if (pl.pincode) setPincode(pl.pincode);
          if (pl.locality) setLocality(pl.locality);
          if (pl.pin) setPin(pl.pin);
        }} />
        {pin ? <AppText variant="secondary" testID="hh-pin-saved">{t('household.pinSaved')}</AppText> : null}
        <TextField testID="hh-address" label={t('household.address')} value={address} onChangeText={setAddress} multiline />
        <TextField testID="hh-pincode" label={t('household.pincode')} value={pincode} onChangeText={(v) => setPincode(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} />
        <TextField testID="hh-locality" label={t('household.locality')} value={locality} onChangeText={setLocality} />
        <AppText variant="bodyStrong">{t('household.materialsTitle')}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {activeMaterials().map((m) => <Chip key={m.id} label={tDynamic(t, m.labelKey)} selected={materials.includes(m.id)} onPress={() => toggle(m.id)} testID={`hh-mat-${m.id}`} />)}
        </View>
        <AppText variant="secondary">{t('household.noFee')}</AppText>
        {save.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${save.error.message}`}</AppText> : null}
      </Screen>
    </HomeGate>
  );
}
