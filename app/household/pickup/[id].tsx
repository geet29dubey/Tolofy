import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, Checkbox, Chip, ChoiceRow, Screen, StatusChip, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { CollectorCard } from '@/features/home/CollectorCard';
import { HomeGate } from '@/features/home/HomeGate';
import { scheduleRepeatReminder } from '@/features/notifications/push';
import { useAvailableSlots, useHomeApi, useHomeMutation, usePickup } from '@/features/home/hooks';
import { PickupStateChip } from '@/features/home/PickupStateChip';
import { householdActions, itemNetPaise, TIMELINE } from '@/features/home/rules';
import { dayText, windowText } from '@/features/home/slotFormat';
import { DIFFERENT_REASONS, type DifferentReason, type Pickup } from '@/features/home/types';
import { tDynamic } from '@/i18n/dynamic';
import { confirmAsync } from '@/lib/dialog';
import { formatDateTime, formatINR, formatIndianPhone, formatKg, formatRate } from '@/lib/format';
import { telUrl } from '@/lib/links';
import { colors, fonts, radius, space, useTheme } from '@/theme';

export default function HouseholdPickup() {
  return <HomeGate><Inner /></HomeGate>;
}

function Inner() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const q = usePickup(id);
  const pk = q.data;
  const [issue, setIssue] = useState('');
  const [showIssue, setShowIssue] = useState(false);
  const act = useHomeMutation((api, v: { action: ReturnType<typeof householdActions>[number]; note?: string }) => api.householdAction(id, v.action, v.note ?? null));
  const noShow = useHomeMutation((api, _: void) => api.markNoShow(id, null));
  if (!pk) return <Screen topInset={false}>{q.error ? <AppText color={p.errorText}>{`⚠ ${q.error.message}`}</AppText> : null}</Screen>;
  const actions = householdActions(pk.state, pk.paidPaise != null);
  const stepIdx = TIMELINE.indexOf(pk.state);

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('household.pickups'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText variant="heading" testID="hh-state">{pk.waitlisted ? t('household.waitlisted') : tDynamic(t, `household.states.${pk.state}`)}</AppText>
      <PickupStateChip state={pk.state} waitlisted={pk.waitlisted} testID="hh-state-chip" />
      {stepIdx >= 0 ? (
        <View style={styles.timeline} accessibilityLabel={tDynamic(t, `household.states.${pk.state}`)}>
          {TIMELINE.map((s, i) => (
            <View key={s} style={[styles.bar, { backgroundColor: i <= stepIdx ? colors.hara : p.surface }]} />
          ))}
        </View>
      ) : null}
      {pk.windowStart && !pk.waitlisted ? (
        <AppText variant="bodyStrong" testID="hh-arrival">{t('household.arrival', { day: dayText(t, pk.windowStart, lang), window: windowText(pk.windowStart, pk.windowEnd) })}</AppText>
      ) : null}
      {pk.sample ? <AppText variant="secondary">{t('common.sample')}</AppText> : null}

      {pk.waitlisted ? <WaitlistBox pk={pk} /> : null}
      {pk.collector ? <CollectorBox pk={pk} /> : null}
      {noShow.isSuccess ? <AppText variant="bodyStrong" testID="hh-no-show-done">{t('household.noShowDone')}</AppText> : null}
      {pk.canReportNoShow ? (
        <Button variant="danger" icon="alert-circle-outline" label={t('household.noShow')} loading={noShow.isPending} testID="hh-no-show"
          onPress={async () => { if (await confirmAsync({ title: t('household.noShow'), confirmLabel: t('household.noShow'), cancelLabel: t('common.cancel'), destructive: true })) noShow.mutate(); }} />
      ) : null}
      {noShow.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${noShow.error.message}`}</AppText> : null}

      {pk.verifyCode ? (
        <Card testID="hh-code-card">
          <AppText variant="bodyStrong">{t('household.code')}</AppText>
          <AppText style={styles.code} color={p.value} testID="hh-code" align="center">{pk.verifyCode}</AppText>
          <AppText variant="secondary">{t('household.codeNote')}</AppText>
        </Card>
      ) : null}

      <Card>
        <AppText variant="bodyStrong">{pk.items.some((i) => i.actualKg != null) ? t('household.weighed') : t('household.bookTitle')}</AppText>
        {pk.items.map((i) => (
          <View key={i.id} style={styles.line}>
            <View style={styles.flex}>
              <AppText>{gradeLabel(t, i.gradeCode)}</AppText>
              <AppText variant="secondary">
                {i.actualKg != null && i.ratePaise != null ? t('household.item', { kg: formatKg(i.actualKg), rate: formatRate(i.ratePaise / 100) }) : `~${formatKg(i.estKg)}`}
              </AppText>
              {i.deductionPaise ? <AppText variant="secondary">{t('household.deduction', { amount: formatINR(i.deductionPaise / 100), reason: i.deductionReason ? tDynamic(t, `ledger.reasons.${i.deductionReason}`) : '' })}</AppText> : null}
            </View>
            {i.actualKg != null ? <AppText variant="bodyStrong">{formatINR(itemNetPaise(i) / 100)}</AppText> : null}
          </View>
        ))}
        {pk.items.some((i) => i.actualKg != null) ? (
          <View style={styles.line}>
            <AppText variant="title" style={styles.flex}>{t('household.total')}</AppText>
            <AmountText value={pk.totalPaise / 100} size="lg" />
          </View>
        ) : null}
      </Card>

      {pk.state === 'weighed' ? (
        <AppText variant="bodyStrong">{pk.paidPaise != null
          ? t('household.paidBy', { amount: formatINR(pk.paidPaise / 100), mode: pk.paymentMode === 'upi' ? 'UPI' : t('ledger.modes.cash') })
          : t('household.waitingPayment')}</AppText>
      ) : null}
      {['requested', 'assigned', 'confirmed', 'en_route'].includes(pk.state) ? <AppText variant="secondary">{t('household.flowNote')}</AppText> : null}

      {actions.includes('confirm') ? (
        <Button label={t('household.confirmPayment', { amount: formatINR((pk.paidPaise ?? 0) / 100) })} onPress={() => act.mutate({ action: 'confirm' })} loading={act.isPending} testID="hh-confirm-pay" />
      ) : null}
      {actions.includes('dispute') ? (
        showIssue ? (
          <>
            <TextField testID="hh-issue" label={t('household.issueNote')} value={issue} onChangeText={setIssue} multiline maxLength={300} />
            <Button variant="danger" label={t('household.raiseIssue')} disabled={!issue.trim()} onPress={() => act.mutate({ action: 'dispute', note: issue.trim() }, { onSuccess: () => setShowIssue(false) })} testID="hh-issue-send" />
          </>
        ) : <Button variant="secondary" label={t('household.raiseIssue')} onPress={() => setShowIssue(true)} testID="hh-raise" />
      ) : null}
      {actions.includes('cancel') ? <Button variant="secondary" label={t('household.cancel')} onPress={() => act.mutate({ action: 'cancel' })} testID="hh-cancel" /> : null}
      {act.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${act.error.message}`}</AppText> : null}

      {pk.receipt ? <ReceiptBox pk={pk} /> : null}
      {pk.state === 'completed' ? <AfterPickup pk={pk} /> : null}
      <IncidentBox id={pk.id} />
    </Screen>
  );
}

/** The assigned collector: public details; the number stays masked until the server allows it. */
function CollectorBox({ pk }: { pk: Pickup }) {
  const { t } = useTranslation();
  const p = useTheme();
  const api = useHomeApi();
  const c = pk.collector!;
  const [phone, setPhone] = useState<string | null>(null);
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const keep = useHomeMutation((a, v: boolean) => a.setKeepCollector(c.orgId, v));
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState<DifferentReason | null>(null);
  const [note, setNote] = useState('');
  const different = useHomeMutation((a, _: void) => a.requestDifferent(pk.id, reason!, note.trim() || null));
  const kept = keep.isSuccess ? keep.variables : c.kept;
  return (
    <Card testID="hh-collector">
      <AppText variant="bodyStrong">{t('household.collector')}</AppText>
      <CollectorCard c={c} />
      <View style={styles.line}>
        <AppText style={styles.flex} testID="hh-phone">{t('household.phone', { phone: phone ? formatIndianPhone(phone) : c.phoneMasked ?? '' })}</AppText>
        {phone ? <Button icon="call" label={t('household.callCollector', { phone: formatIndianPhone(phone) })} onPress={() => Linking.openURL(telUrl(phone))} testID="hh-call" />
          : pk.phoneAvailable ? <Button variant="secondary" icon="eye-outline" label={t('household.showNumber')} testID="hh-show-number"
            onPress={() => api.collectorPhone(pk.id).then(setPhone, (e: Error) => setPhoneErr(e.message))} /> : null}
      </View>
      {!pk.phoneAvailable && !phone ? <AppText variant="secondary">{t('household.phoneLater')}</AppText> : null}
      {phoneErr ? <AppText color={p.errorText}>{`⚠ ${phoneErr}`}</AppText> : null}

      {pk.canKeep ? (
        <>
          <Checkbox testID="hh-keep" label={t('household.keep')} checked={!!kept} onChange={(v) => keep.mutate(v)} />
          <AppText variant="secondary">{t('household.keepNote')}</AppText>
        </>
      ) : null}
      {keep.error ? <AppText color={p.errorText}>{`⚠ ${keep.error.message}`}</AppText> : null}

      {pk.canRequestDifferent ? (
        asking ? (
          <View style={styles.ask}>
            <AppText variant="bodyStrong">{t('household.differentWhy')}</AppText>
            <View style={styles.chips}>
              {DIFFERENT_REASONS.map((r) => <Chip key={r} label={tDynamic(t, `household.reasons.${r}`)} selected={reason === r} onPress={() => setReason(r)} testID={`hh-reason-${r}`} />)}
            </View>
            <TextField label={t('household.differentNote')} value={note} onChangeText={setNote} maxLength={300} />
            <Button label={t('household.differentSend')} disabled={!reason} loading={different.isPending} testID="hh-different-send"
              onPress={() => different.mutate(undefined, { onSuccess: () => setAsking(false) })} />
          </View>
        ) : <Button variant="secondary" icon="swap-horizontal" label={t('household.requestDifferent')} onPress={() => setAsking(true)} testID="hh-different" />
      ) : null}
      {different.isSuccess ? <AppText variant="bodyStrong">{t('household.differentDone')}</AppText> : null}
      {different.error ? <AppText color={p.errorText}>{`⚠ ${different.error.message}`}</AppText> : null}
    </Card>
  );
}

/** Nobody was free: the household can wait or move to a time that has opened. */
function WaitlistBox({ pk }: { pk: Pickup }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const [open, setOpen] = useState(false);
  const slots = useAvailableSlots(open);
  const moveTo = useHomeMutation((a, v: { slotId: string; date: string }) => a.moveToSlot(pk.id, v.slotId, v.date));
  return (
    <Card testID="hh-waitlist">
      <AppText>{t('household.waitlistNote')}</AppText>
      {!open ? <Button variant="secondary" label={t('household.pickNewSlot')} onPress={() => setOpen(true)} testID="hh-pick-new" /> : (
        <View style={styles.chips}>
          {slots.data?.length === 0 ? <AppText>{t('household.noSlots')}</AppText> : null}
          {slots.data?.map((s, i) => (
            <Chip key={`${s.slotId}:${s.date}`} testID={`hh-move-${i}`} label={t('household.slotLabel', { day: dayText(t, s.windowStart, lang), window: windowText(s.windowStart, s.windowEnd) })}
              selected={false} onPress={() => moveTo.mutate({ slotId: s.slotId, date: s.date })} />
          ))}
        </View>
      )}
      {moveTo.error ? <AppText color={p.errorText}>{`⚠ ${moveTo.error.message}`}</AppText> : null}
    </Card>
  );
}

function ReceiptBox({ pk }: { pk: Pickup }) {
  const { t, i18n } = useTranslation();
  const r = pk.receipt!;
  return (
    <View style={styles.receipt} testID="hh-receipt">
      <AppText variant="title" color={colors.koyla}>{t('household.receipt', { no: r.receiptNo })}</AppText>
      <AmountText value={r.totalPaise / 100} size="lg" />
      <AppText color={colors.graphite}>{`${r.paymentMode === 'upi' ? 'UPI' : t('ledger.modes.cash')}${r.paymentRef ? ` · ${r.paymentRef}` : ''} · ${formatDateTime(r.createdAt, i18n.language === 'en' ? 'en' : 'hi')}`}</AppText>
      <StatusChip status="verified" word={t('receipt.confirmedExplain')} />
    </View>
  );
}

function AfterPickup({ pk }: { pk: Pickup }) {
  const { t } = useTranslation();
  const p = useTheme();
  const [rating, setRating] = useState(0);
  const [reminder, setReminder] = useState<'15' | '30' | '60' | null>(null);
  const review = useHomeMutation((api, r: number) => api.review(pk.id, r, null));
  const remind = useHomeMutation(async (api, d: number) => {
    await api.setReminder(d);
    await scheduleRepeatReminder(d, t('notifications.reminderTitle'), t('notifications.reminderBody')).catch(() => false);
  });
  return (
    <Card>
      {pk.reviewed || review.isSuccess ? <AppText variant="bodyStrong">{t('household.reviewThanks')}</AppText> : (
        <>
          <AppText variant="bodyStrong">{t('household.review')}</AppText>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Ionicons key={n} name={n <= rating ? 'star' : 'star-outline'} size={36} color={colors.amber} onPress={() => { setRating(n); review.mutate(n); }}
                accessibilityRole="button" accessibilityLabel={`${n}`} testID={`hh-star-${n}`} />
            ))}
          </View>
        </>
      )}
      <AppText variant="bodyStrong">{t('household.reminder')}</AppText>
      <ChoiceRow options={['15', '30', '60'] as const} value={reminder} onChange={(d) => { setReminder(d); remind.mutate(Number(d)); }} label={(d) => t('household.reminderDays', { days: d })} />
      {remind.isSuccess && reminder ? <AppText variant="secondary" color={p.success}>{t('household.reminderSet', { days: reminder })}</AppText> : null}
    </Card>
  );
}

function IncidentBox({ id }: { id: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<'safety' | 'behaviour' | 'payment' | 'no_show' | 'weighing' | 'other'>('other');
  const [note, setNote] = useState('');
  const send = useHomeMutation((api, _: void) => api.reportIncident(id, cat, note.trim()));
  if (send.isSuccess) return <AppText variant="secondary">{t('household.reportSent')}</AppText>;
  if (!open) return <Button variant="secondary" icon="flag-outline" label={t('household.report')} onPress={() => setOpen(true)} testID="hh-report" />;
  return (
    <Card>
      <ChoiceRow options={['safety', 'behaviour', 'payment', 'no_show', 'weighing', 'other'] as const} value={cat} onChange={setCat} label={(c) => tDynamic(t, `household.reportCats.${c}`)} />
      <TextField label={t('trust.note')} value={note} onChangeText={setNote} multiline maxLength={1000} />
      <Button label={t('trust.send')} disabled={note.trim().length < 3} onPress={() => send.mutate()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  timeline: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 8, borderRadius: radius.pill },
  code: { fontFamily: fonts.headingBold, fontSize: 48, lineHeight: 58, letterSpacing: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
  flex: { flex: 1 },
  receipt: { backgroundColor: colors.cream, borderColor: colors.ret, borderWidth: 2, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  stars: { flexDirection: 'row', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  ask: { gap: space.sm },
});
