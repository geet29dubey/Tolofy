import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Chip, MaterialPicker, Screen, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { activeMaterials } from '@/features/catalogue/seed';
import { HomeGate } from '@/features/home/HomeGate';
import { useHomeApi, useHomeMutation, useHouseholdMe } from '@/features/home/hooks';
import { BLOCKED_ITEMS } from '@/features/home/rules';
import { tDynamic } from '@/i18n/dynamic';
import { formatDateTime } from '@/lib/format';
import { space, useTheme } from '@/theme';

type WindowKey = 'today_evening' | 'tomorrow_morning' | 'tomorrow_evening' | 'weekend';

/** IST windows as UTC instants. */
function windowRange(key: WindowKey, now = new Date()): [string, string] {
  const ist = new Date(now.getTime() + 5.5 * 3_600_000);
  const day = (offset: number, h: number) => new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + offset, h) - 5.5 * 3_600_000).toISOString();
  if (key === 'today_evening') return [day(0, 17), day(0, 20)];
  if (key === 'tomorrow_morning') return [day(1, 8), day(1, 11)];
  if (key === 'tomorrow_evening') return [day(1, 17), day(1, 20)];
  const toSat = (6 - ist.getUTCDay() + 7) % 7 || 7;
  return [day(toSat, 9), day(toSat, 13)];
}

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
  const addr = me.data?.addresses[0];
  const drives = useQuery({ queryKey: ['home', 'drives', addr?.pincode], queryFn: () => api.drives(addr!.pincode), enabled: !!addr });
  const [grade, setGrade] = useState<string[]>([]);
  const [kg, setKg] = useState('');
  const [items, setItems] = useState<{ gradeCode: string; estKg: number }[]>([]);
  const [win, setWin] = useState<WindowKey | null>('tomorrow_morning');
  const [drive, setDrive] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [key] = useState(() => randomUUID());
  const book = useHomeMutation((a, _: void) => {
    const [ws, we] = win ? windowRange(win) : [null, null];
    return a.requestPickup({ addressId: addr!.id, items, windowStart: drive ? null : ws, windowEnd: drive ? null : we, societyDriveId: drive, notes: notes.trim() || null }, key);
  });

  const add = () => {
    if (!grade[0] || !(Number(kg) > 0)) return;
    setItems([...items.filter((i) => i.gradeCode !== grade[0]), { gradeCode: grade[0], estKg: Math.min(500, Number(kg)) }]);
    setGrade([]);
    setKg('');
  };

  return (
    <Screen topInset={false} footer={<Button label={t('household.request')} disabled={!addr || items.length === 0 || (!win && !drive)} loading={book.isPending}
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

      <Card>
        <AppText variant="bodyStrong">{t('household.when')}</AppText>
        <View style={styles.chips}>
          {(['today_evening', 'tomorrow_morning', 'tomorrow_evening', 'weekend'] as const).map((w) => (
            <Chip key={w} label={tDynamic(t, `household.windows.${w}`)} selected={win === w && !drive} onPress={() => { setWin(w); setDrive(null); }} testID={`hh-win-${w}`} />
          ))}
        </View>
        {drives.data?.length ? <AppText variant="bodyStrong">{t('household.societyDrives')}</AppText> : null}
        {drives.data?.map((d) => (
          <Chip key={d.id} selected={drive === d.id} onPress={() => { setDrive(d.id); setWin(null); }}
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
