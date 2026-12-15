import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Chip, MaterialPicker, Screen, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { activeMaterials } from '@/features/catalogue/seed';
import { HomeGate } from '@/features/home/HomeGate';
import { useAvailableSlots, useHomeApi, useHomeMutation, useHouseholdMe } from '@/features/home/hooks';
import { BLOCKED_ITEMS } from '@/features/home/rules';
import { dayText, windowText } from '@/features/home/slotFormat';
import { tDynamic } from '@/i18n/dynamic';
import { formatDateTime } from '@/lib/format';
import { space, useTheme } from '@/theme';

export default function BookPickup() {
  return <HomeGate><Inner /></HomeGate>;
}

function Inner() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const api = useHomeApi();
  const me = useHouseholdMe();
  const { material } = useLocalSearchParams<{ material?: string }>();
  const [onlyMaterial, setOnlyMaterial] = useState<string | null>(material && activeMaterials().some((m) => m.id === material) ? material : null);
  const [addrId, setAddrId] = useState<string | null>(null);
  const addresses = me.data?.addresses ?? [];
  const addr = addresses.find((a) => a.id === addrId) ?? addresses[0];
  const drives = useQuery({ queryKey: ['home', 'drives', addr?.pincode], queryFn: () => api.drives(addr!.pincode), enabled: !!addr });
  const [grade, setGrade] = useState<string[]>([]);
  const [kg, setKg] = useState('');
  const [items, setItems] = useState<{ gradeCode: string; estKg: number }[]>([]);
  const slots = useAvailableSlots(!!addr, addr?.id ?? null);
  const [slot, setSlot] = useState<{ slotId: string; date: string } | null>(null);
  const [drive, setDrive] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [key] = useState(() => randomUUID());
  // The household picks a time; Tolofy assigns the collector. A society drive keeps its organiser.
  const book = useHomeMutation(async (a, _: void): Promise<string> => {
    const base = { addressId: addr!.id, items, notes: notes.trim() || null };
    if (drive) return a.joinDrive({ ...base, societyDriveId: drive }, key);
    return (await a.bookSlot({ ...base, slotId: slot!.slotId, date: slot!.date }, key)).id;
  });

  const add = () => {
    if (!grade[0] || !(Number(kg) > 0)) return;
    setItems([...items.filter((i) => i.gradeCode !== grade[0]), { gradeCode: grade[0], estKg: Math.min(500, Number(kg)) }]);
    setGrade([]);
    setKg('');
  };

  return (
    <Screen topInset={false} footer={<Button label={t('household.request')} disabled={!addr || items.length === 0 || (!slot && !drive)} loading={book.isPending}
      onPress={() => book.mutate(undefined, { onSuccess: (id) => router.replace(`/household/pickup/${id}`) })} testID="hh-request" />}>
      <Stack.Screen options={{ headerShown: true, title: t('household.book'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText variant="title">{t('household.bookTitle')}</AppText>

      <Card>
        <AppText variant="bodyStrong">{t('household.allowed')}</AppText>
        <MaterialPicker selected={grade} onChange={setGrade} multiple={false}
          materials={onlyMaterial ? activeMaterials().filter((m) => m.id === onlyMaterial) : undefined} />
        {onlyMaterial ? <Button variant="secondary" label={t('household.showAll')} onPress={() => setOnlyMaterial(null)} testID="hh-show-all" /> : null}
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField testID="hh-kg" label={t('household.estKg')} value={kg} onChangeText={(v) => setKg(v.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" />
          </View>
          <View style={styles.addBtn}><Button label={t('household.addItem')} disabled={!grade[0] || !(Number(kg) > 0)} onPress={add} testID="hh-add" /></View>
        </View>
        {items.map((i) => (
          <View key={i.gradeCode} style={styles.row}>
            <AppText style={styles.flex}>{`${gradeLabel(t, i.gradeCode)} · ~${i.estKg} kg`}</AppText>
            <Button variant="secondary" label={t('household.remove')} onPress={() => setItems(items.filter((x) => x.gradeCode !== i.gradeCode))} />
          </View>
        ))}
        {items.length === 0 ? <AppText variant="secondary">{t('household.needItem')}</AppText> : null}
      </Card>

      {/* Blocked in the UI and refused by the server. */}
      <Card testID="hh-blocked">
        <AppText variant="bodyStrong" color={p.errorText}>{`⛔ ${t('household.blocked')}`}</AppText>
        {BLOCKED_ITEMS.map((b) => (
          <View key={b.key} style={styles.row}>
            <Ionicons name={b.icon} size={22} color={p.errorText} />
            <AppText style={styles.flex}>{tDynamic(t, `household.blockedItems.${b.key}`)}</AppText>
          </View>
        ))}
        <AppText variant="secondary">{t('household.blockedWhy')}</AppText>
      </Card>

      {addresses.length > 1 ? (
        <Card testID="hh-pick-address">
          <AppText variant="bodyStrong">{t('household.pickAddress')}</AppText>
          <View style={styles.chips}>
            {addresses.map((a, i) => (
              <Chip key={a.id} testID={`hh-addr-${i}`} label={`${a.label} · ${a.locality}`} selected={addr?.id === a.id}
                onPress={() => { setAddrId(a.id); setSlot(null); setDrive(null); }} />
            ))}
          </View>
          {addr ? <AppText variant="secondary">{addr.address}</AppText> : null}
        </Card>
      ) : null}
      <Card>
        <AppText variant="bodyStrong">{t('household.when')}</AppText>
        <AppText variant="secondary">{t('household.slotHint')}</AppText>
        {slots.data && slots.data.length === 0 ? <AppText testID="hh-no-slots">{t('household.noSlots')}</AppText> : null}
        {slots.isLoading ? <ActivityIndicator color={p.primary} /> : null}
        {slots.error ? <AppText variant="bodyStrong" color={p.errorText} testID="hh-slots-error">{`⚠ ${slots.error.message}`}</AppText> : null}
        <View style={styles.chips}>
          {slots.data?.map((s, i) => (
            <Chip key={`${s.slotId}:${s.date}`} testID={`hh-slot-${i}`}
              label={`${t('household.slotLabel', { day: dayText(t, s.windowStart, lang), window: windowText(s.windowStart, s.windowEnd) })} · ${t('household.spotsLeft', { n: s.spotsLeft })}`}
              selected={!drive && slot?.slotId === s.slotId && slot.date === s.date} onPress={() => { setSlot({ slotId: s.slotId, date: s.date }); setDrive(null); }} />
          ))}
        </View>
        {drives.data?.length ? <AppText variant="bodyStrong">{t('household.societyDrives')}</AppText> : null}
        {drives.data?.map((d) => (
          <Chip key={d.id} selected={drive === d.id} onPress={() => { setDrive(d.id); setSlot(null); }}
            label={`${t('household.joinDrive', { name: d.societyName })} · ${formatDateTime(d.startsAt, lang)}`} testID="hh-drive" />
        ))}
      </Card>
      <TextField label={t('household.notes')} value={notes} onChangeText={setNotes} maxLength={300} />
      <AppText variant="secondary">{t('household.noFee')}</AppText>
      {book.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${book.error.message}`}</AppText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  addBtn: { width: 100, marginTop: space.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
