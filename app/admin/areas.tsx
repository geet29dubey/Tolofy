import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Chip, StatusChip, TextField } from '@/components/ui';
import { AdminGate, errText } from '@/features/admin/AdminGate';
import { adminApi, useAdminMutation, useAdminZones, type AdminZone } from '@/features/admin/api';
import { space, useTheme } from '@/theme';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const parsePincodes = (s: string) => Array.from(new Set(s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean)));
const hm = (s: string) => s.slice(0, 5);

/** Service areas (a name, a city and the pincodes in it) and the weekly pickup times in each. */
export default function AdminAreas() {
  const { t } = useTranslation();
  const p = useTheme();
  const zones = useAdminZones();
  const [creating, setCreating] = useState(false);
  return (
    <AdminGate title={t('admin.areas')}>
      {zones.isLoading ? <ActivityIndicator color={p.primary} /> : null}
      {zones.error ? <AppText color={p.errorText}>{errText(zones.error)}</AppText> : null}
      {creating ? <ZoneForm zone={null} onDone={() => setCreating(false)} /> : (
        <Button icon="add" label={t('admin.newArea')} onPress={() => setCreating(true)} testID="admin-new-area" />
      )}
      {zones.data?.map((z) => <ZoneCard key={z.id} zone={z} />)}
    </AdminGate>
  );
}

function ZoneForm({ zone, onDone }: { zone: AdminZone | null; onDone: () => void }) {
  const { t } = useTranslation();
  const p = useTheme();
  const [name, setName] = useState(zone?.name ?? '');
  const [city, setCity] = useState(zone?.city ?? '');
  const [pins, setPins] = useState(zone?.pincodes.join(', ') ?? '');
  const list = parsePincodes(pins);
  const valid = name.trim().length >= 2 && city.trim().length >= 2 && list.length > 0 && list.every((x) => /^\d{6}$/.test(x));
  const save = useAdminMutation((_: void) => adminApi.saveZone(zone?.id ?? null, { name: name.trim(), city: city.trim(), pincodes: list, active: zone?.active ?? true }));
  return (
    <Card testID="admin-area-form">
      <TextField label={t('admin.areaName')} value={name} onChangeText={setName} maxLength={60} testID="admin-area-name" />
      <TextField label={t('admin.city')} value={city} onChangeText={setCity} maxLength={60} testID="admin-area-city" />
      <TextField label={t('admin.pincodes')} value={pins} onChangeText={setPins} keyboardType="numbers-and-punctuation" testID="admin-area-pincodes" />
      <Button label={t('admin.saveArea')} disabled={!valid} loading={save.isPending} onPress={() => save.mutate(undefined, { onSuccess: onDone })} testID="admin-area-save" />
      <Button variant="secondary" label={t('admin.cancel')} onPress={onDone} />
      {save.error ? <AppText color={p.errorText}>{errText(save.error)}</AppText> : null}
    </Card>
  );
}

function ZoneCard({ zone }: { zone: AdminZone }) {
  const { t } = useTranslation();
  const p = useTheme();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const toggle = useAdminMutation((_: void) => adminApi.saveZone(zone.id, { name: zone.name, city: zone.city, pincodes: zone.pincodes, active: !zone.active }));
  const slot = useAdminMutation((x: { id: string; active: boolean }) => adminApi.setSlotActive(x.id, x.active));
  if (editing) return <ZoneForm zone={zone} onDone={() => setEditing(false)} />;
  return (
    <Card testID={`admin-area-${zone.name}`}>
      <View style={styles.row}>
        <AppText variant="title" style={styles.flex}>{`${zone.name}, ${zone.city}`}</AppText>
        <StatusChip status={zone.active ? 'verified' : 'private'} word={zone.active ? t('admin.on') : t('admin.off')} />
      </View>
      <AppText>{zone.pincodes.join(', ')}</AppText>
      <AppText variant="secondary">{t('admin.collectorsInArea', { n: zone.collectors })}</AppText>
      {zone.slots.length === 0 ? <AppText color={p.errorText}>{t('admin.noTimes')}</AppText> : null}
      {zone.slots.map((s) => (
        <View key={s.id} style={styles.row}>
          <AppText style={[styles.flex, !s.active && { color: p.textSecondary, textDecorationLine: 'line-through' }]}>
            {`${t(`admin.weekdays.${s.weekday}` as 'admin.weekdays.1')} ${hm(s.start)}–${hm(s.end)} · ${s.capacity}`}
          </AppText>
          <Chip label={s.active ? t('admin.turnOff') : t('admin.turnOn')} selected={false} onPress={() => slot.mutate({ id: s.id, active: !s.active })} />
        </View>
      ))}
      {adding ? <SlotForm zoneId={zone.id} onDone={() => setAdding(false)} /> : (
        <Button icon="time-outline" label={t('admin.addTimes')} onPress={() => setAdding(true)} testID="admin-add-times" />
      )}
      <View style={styles.row}>
        <View style={styles.flex}><Button variant="secondary" label={t('admin.edit')} onPress={() => setEditing(true)} /></View>
        <View style={styles.flex}>
          <Button variant="secondary" label={zone.active ? t('admin.turnOff') : t('admin.turnOn')} loading={toggle.isPending} onPress={() => toggle.mutate()} />
        </View>
      </View>
      {toggle.error || slot.error ? <AppText color={p.errorText}>{errText(toggle.error ?? slot.error)}</AppText> : null}
    </Card>
  );
}

function SlotForm({ zoneId, onDone }: { zoneId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const p = useTheme();
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [start, setStart] = useState('10:00');
  const [end, setEnd] = useState('12:00');
  const [cap, setCap] = useState('4');
  const capN = Number(cap);
  const valid = days.length > 0 && TIME_RE.test(start) && TIME_RE.test(end) && start < end && Number.isInteger(capN) && capN >= 1 && capN <= 100;
  const save = useAdminMutation((_: void) => adminApi.addSlots(zoneId, { weekdays: days, start, end, capacity: capN }));
  const flip = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort()));
  return (
    <View style={styles.form} testID="admin-slot-form">
      <AppText variant="bodyStrong">{t('admin.days')}</AppText>
      <View style={styles.chips}>
        {WEEKDAYS.map((d) => (
          <Chip key={d} label={t(`admin.weekdays.${d}`)} selected={days.includes(d)} onPress={() => flip(d)} testID={`admin-day-${d}`} />
        ))}
      </View>
      <View style={styles.row}>
        <View style={styles.flex}><TextField label={t('admin.from')} value={start} onChangeText={setStart} maxLength={5} testID="admin-slot-start" /></View>
        <View style={styles.flex}><TextField label={t('admin.to')} value={end} onChangeText={setEnd} maxLength={5} testID="admin-slot-end" /></View>
      </View>
      <TextField label={t('admin.capacity')} value={cap} onChangeText={setCap} keyboardType="number-pad" maxLength={3} testID="admin-slot-capacity" />
      <Button label={t('admin.saveTimes')} disabled={!valid} loading={save.isPending} onPress={() => save.mutate(undefined, { onSuccess: onDone })} testID="admin-slot-save" />
      <Button variant="secondary" label={t('admin.cancel')} onPress={onDone} />
      {save.error ? <AppText color={p.errorText}>{errText(save.error)}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  form: { gap: space.sm },
});
