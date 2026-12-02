import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, ChoiceRow, Screen, StatusChip, TextField, WeightText } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { isSubscriptionError, NeedsTrader } from '@/features/trader/components';
import { useLoad, useTraderMutation } from '@/features/trader/hooks';
import { loadProfit, type ProfitView } from '@/features/trader/profit';
import { reconcile, totalLoss, type StepView } from '@/features/trader/reconcile';
import { WEIGH_STEPS, type CostKind, type ExceptionClass, type WeighStep } from '@/features/trader/types';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatDateTime, formatINR, formatKg, formatRate } from '@/lib/format';
import { weighmentUrl } from '@/lib/links';
import { shareReceiptLink } from '@/features/receipts/share';
import { useSessionStore } from '@/stores/session';
import { colors, radius, space, useTheme } from '@/theme';

const num = (v: string) => v.replace(/[^\d.]/g, '');
const signedKg = (kg: number) => `${kg > 0 ? '+' : kg < 0 ? '−' : ''}${formatKg(Math.abs(kg))}`;
const defaultParty = (s: WeighStep) => (s === 'supplier_receipt' ? 'supplier' : s === 'buyer_received' || s === 'accepted' ? 'buyer' : 'self');

export default function LoadScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const load = useLoad(id);
  const [weighing, setWeighing] = useState<{ step: WeighStep; supersedesId: string | null } | null>(null);
  const [classifying, setClassifying] = useState<WeighStep | null>(null);
  const close = useTraderMutation((api, _: void) => api.closePool(id));

  if (isSubscriptionError(load.error)) return <Screen topInset={false}><NeedsTrader /></Screen>;
  const d = load.data;
  if (!d) return <Screen topInset={false}>{null}</Screen>;
  const steps = reconcile(d.observations, d.exceptions);
  const loss = totalLoss(steps);
  const { projected, actual } = loadProfit({ allocations: d.allocations, buyerRatePaise: d.pool.buyerRatePaise,
    buyerDeductionPaise: d.manifest?.buyerDeductionPaise ?? 0, observations: d.observations, costs: d.costs });
  const hasAccepted = steps.find((s) => s.step === 'accepted')?.kg != null;

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('trader.recon.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <Card>
        <AppText variant="title">{`${gradeLabel(t, d.pool.gradeCode)} · ${d.pool.buyerName ?? ''}${d.pool.sample ? ` ${t('common.sample')}` : ''}`}</AppText>
        {d.manifest ? <AppText variant="secondary">{`${d.manifest.vehicleNo} · ${formatDateTime(d.manifest.dispatchedAt, lang)}`}</AppText> : null}
        <AppText variant="bodyStrong">{tDynamic(t, `trader.pools.status.${d.pool.status}`)}</AppText>
        {loss.lossKg !== null ? (
          <AppText variant="bodyStrong" testID="total-loss">
            {t('trader.recon.totalLoss', { first: formatKg(loss.firstKg!), last: formatKg(loss.lastKg!), loss: signedKg(loss.lossKg) })}
          </AppText>
        ) : null}
        <AppText variant="secondary">{t('trader.recon.neverOverwritten')}</AppText>
      </Card>

      {/* Stepper: Supplier receipt → Warehouse intake → Dispatch → Buyer received → Accepted */}
      <View testID="recon-stepper">
        {steps.map((s, i) => (
          <StepRow key={s.step} s={s} last={i === WEIGH_STEPS.length - 1} lang={lang}
            onWeigh={() => setWeighing({ step: s.step, supersedesId: s.current?.id ?? null })}
            onClassify={() => setClassifying(s.step)}
            open={weighing?.step === s.step ? 'weigh' : classifying === s.step ? 'classify' : null}
            weighForm={weighing?.step === s.step && d.manifest ? (
              <WeighForm manifestId={d.manifest.id} step={s.step} supersedesId={weighing.supersedesId} onDone={() => setWeighing(null)} />
            ) : null}
            classifyForm={classifying === s.step && d.manifest ? (
              <ClassifyForm manifestId={d.manifest.id} s={s} prevStep={prevWeighed(steps, i)} onDone={() => setClassifying(null)} />
            ) : null}
          />
        ))}
      </View>

      {d.manifest && d.pool.status === 'dispatched' ? <BuyerDeduction manifestId={d.manifest.id} current={d.manifest.buyerDeductionPaise} /> : null}

      <AppText variant="title">{t('trader.profit.title')}</AppText>
      <ProfitTable projected={projected} actual={actual} />
      {!actual ? <AppText variant="secondary">{t('trader.profit.notAccepted')}</AppText> : null}
      <AddCost poolId={id} />

      {d.pool.status === 'closed' ? (
        <Button variant="secondary" icon="wallet-outline" label={t('trust.settlements.open')} onPress={() => router.push('/trader/settlements')} testID="open-settlements" />
      ) : null}
      {d.pool.status === 'dispatched' ? (
        <Button label={t('trader.recon.close')} disabled={!hasAccepted} loading={close.isPending} onPress={() => close.mutate()} testID="load-close" />
      ) : null}
    </Screen>
  );
}

function prevWeighed(steps: StepView[], i: number): WeighStep | null {
  for (let j = i - 1; j >= 0; j--) if (steps[j]!.kg !== null) return steps[j]!.step;
  return null;
}

function StepRow(props: {
  s: StepView; last: boolean; lang: 'hi' | 'en'; open: 'weigh' | 'classify' | null;
  onWeigh: () => void; onClassify: () => void; weighForm: React.ReactNode; classifyForm: React.ReactNode;
}) {
  const { t } = useTranslation();
  const p = useTheme();
  const { s } = props;
  const done = s.kg !== null;
  return (
    <View style={styles.stepWrap} testID={`step-${s.step}`}>
      <View style={styles.rail}>
        <View style={[styles.dot, { backgroundColor: done ? colors.hara : p.background, borderColor: done ? colors.hara : p.border }]}>
          {done ? <Ionicons name="checkmark" size={16} color={colors.cream} /> : null}
        </View>
        {!props.last ? <View style={[styles.line, { backgroundColor: p.border }]} /> : null}
      </View>
      <Card style={styles.stepCard}>
        <AppText variant="bodyStrong">{tDynamic(t, `trader.recon.steps.${s.step}`)}</AppText>
        {done ? <WeightText kg={s.kg!} size="lg" /> : <AppText variant="secondary">{t('trader.recon.notWeighed')}</AppText>}
        {s.current ? (
          <AppText variant="secondary">
            {[tDynamic(t, `trader.recon.source.${s.current.source}`), s.current.ticketNo, t('ledger.version', { v: s.current.version })].filter(Boolean).join(' · ')}
          </AppText>
        ) : null}
        {s.diffKg !== null ? (
          <View style={styles.diffRow}>
            <AppText variant="bodyStrong" color={s.diffKg < 0 ? p.errorText : p.text} testID={`diff-${s.step}`}>
              {`${signedKg(s.diffKg)}${s.diffPct !== null ? ` (${s.diffPct}%)` : ''}`}
            </AppText>
            {s.diffKg !== 0 ? (
              s.unexplainedKg === 0 ? (
                <StatusChip status="verified" word={t('trader.recon.explained', { kg: formatKg(Math.abs(s.explainedKg)) })} />
              ) : (
                <StatusChip status="pending" word={t('trader.recon.unexplained', { kg: formatKg(Math.abs(s.unexplainedKg)) })} />
              )
            ) : null}
          </View>
        ) : null}
        {s.exceptions.map((x) => (
          <AppText key={x.id} variant="secondary">
            {`${tDynamic(t, `trader.recon.classes.${x.classification}`)} ${signedKg(x.diffKg)}${x.recoveredPaise ? ` · ${formatINR(x.recoveredPaise / 100)}` : ''}${x.evidencePath ? ` · 📎 ${x.evidencePath}` : ` · ${t('trader.recon.noEvidence')}`}${x.note ? ` · ${x.note}` : ''}`}
          </AppText>
        ))}
        {s.current ? <TwoSided s={s} /> : null}
        {s.history.length ? (
          <AppText variant="secondary">{`${t('trader.recon.versions')}: ${s.history.map((h) => `v${h.version} ${formatKg(h.kg)}`).join(', ')}`}</AppText>
        ) : null}
        {props.open === null ? (
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button variant="secondary" label={done ? t('trader.recon.correct') : t('trader.recon.addWeight')} onPress={props.onWeigh} testID={`weigh-${s.step}`} />
            </View>
            {s.diffKg !== null && s.unexplainedKg !== 0 ? (
              <View style={styles.flex}>
                <Button variant="secondary" label={t('trader.recon.classify')} onPress={props.onClassify} testID={`classify-${s.step}`} />
              </View>
            ) : null}
          </View>
        ) : null}
        {props.weighForm}
        {props.classifyForm}
      </Card>
    </View>
  );
}

/** Two-sided status of the current reading, and a link for the other side to confirm or dispute it. */
function TwoSided({ s }: { s: StepView }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const business = useSessionStore((st) => st.profile?.name ?? '');
  const share = useTraderMutation((api, id: string) => api.shareWeighment(id));
  const o = s.current!;
  const status = o.counterpartyStatus ?? 'pending';
  const send = () =>
    share.mutate(o.id, {
      onSuccess: (token) => void shareReceiptLink(t('trust.weight.shareText', { business, kg: formatKg(o.kg), step: tDynamic(t, `trader.recon.steps.${s.step}`),
        date: formatDate(o.observedAt, lang), link: weighmentUrl(token) }), null),
    });
  return (
    <View style={styles.twoSided} testID={`two-sided-${s.step}`}>
      {status === 'confirmed' ? <StatusChip status="verified" word={t('trust.weight.confirmed')} /> : null}
      {status === 'disputed' ? <StatusChip status="dispute" word={t('trust.weight.disputed', { kg: formatKg(o.counterpartyKg ?? 0) })} /> : null}
      {status === 'pending' ? (
        o.shareToken ? <StatusChip status="pending" word={t('trust.weight.waiting')} /> : <AppText variant="secondary">{t('trust.weight.oneSide')}</AppText>
      ) : null}
      {status === 'pending' ? (
        <Button variant="secondary" icon="logo-whatsapp" label={t('trust.weight.share')} loading={share.isPending} onPress={send} testID={`share-weight-${s.step}`} />
      ) : null}
    </View>
  );
}

function WeighForm({ manifestId, step, supersedesId, onDone }: { manifestId: string; step: WeighStep; supersedesId: string | null; onDone: () => void }) {
  const { t } = useTranslation();
  const p = useTheme();
  const [kg, setKg] = useState('');
  const [source, setSource] = useState<'weighbridge' | 'scale' | 'manual'>('weighbridge');
  const [ticket, setTicket] = useState('');
  const [key] = useState(() => randomUUID());
  const save = useTraderMutation((api, _: void) =>
    api.recordWeighment(manifestId, { step, kg: Number(kg), source, ticketNo: ticket.trim() || null, party: defaultParty(step), supersedesId }, key));
  return (
    <View style={styles.form}>
      {supersedesId ? <AppText variant="bodyStrong">{t('trader.recon.correction')}</AppText> : null}
      <TextField testID="weigh-kg" label={t('trader.recon.kg')} value={kg} onChangeText={(v) => setKg(num(v))} keyboardType="decimal-pad" large />
      <ChoiceRow options={['weighbridge', 'scale', 'manual'] as const} value={source} onChange={setSource} label={(x) => tDynamic(t, `trader.recon.source.${x}`)} />
      <TextField label={t('trader.recon.ticket')} value={ticket} onChangeText={setTicket} />
      <View style={styles.actions}>
        <View style={styles.flex}><Button variant="secondary" label={t('common.cancel')} onPress={onDone} /></View>
        <View style={styles.flex}><Button label={t('trader.recon.save')} disabled={!(Number(kg) >= 0) || kg === ''} loading={save.isPending}
          onPress={() => save.mutate(undefined, { onSuccess: onDone })} testID="weigh-save" /></View>
      </View>
      {save.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${save.error.message}`}</AppText> : null}
    </View>
  );
}

function ClassifyForm({ manifestId, s, prevStep, onDone }: { manifestId: string; s: StepView; prevStep: WeighStep | null; onDone: () => void }) {
  const { t } = useTranslation();
  const p = useTheme();
  const [cls, setCls] = useState<ExceptionClass>(s.step === 'accepted' ? 'quality_deduction' : s.step === 'buyer_received' ? 'transit' : 'warehouse');
  const [kg, setKg] = useState(String(Math.abs(s.unexplainedKg)));
  const [evidence, setEvidence] = useState('');
  const [recovered, setRecovered] = useState('');
  const [note, setNote] = useState('');
  const [key] = useState(() => randomUUID());
  const sign = s.unexplainedKg < 0 ? -1 : 1;
  const save = useTraderMutation((api, _: void) =>
    api.recordException(manifestId, {
      fromStep: prevStep ?? s.step, toStep: s.step, diffKg: sign * Number(kg), classification: cls, note: note.trim() || null,
      evidencePath: evidence.trim() || null, recoveredPaise: Math.round(Number(recovered || 0) * 100), supersedesId: null,
    }, key));
  return (
    <View style={styles.form}>
      <ChoiceRow options={['warehouse', 'transit', 'quality_deduction', 'other'] as const} value={cls} onChange={setCls} label={(x) => tDynamic(t, `trader.recon.classes.${x}`)} testIDPrefix="cls" />
      <TextField testID="classify-kg" label={t('trader.recon.kg')} value={kg} onChangeText={(v) => setKg(num(v))} keyboardType="decimal-pad" />
      <TextField testID="classify-evidence" label={t('trader.recon.evidence')} value={evidence} onChangeText={setEvidence} />
      <TextField testID="classify-recovered" label={t('trader.recon.recovered')} value={recovered} onChangeText={(v) => setRecovered(num(v))} prefix="₹" keyboardType="decimal-pad" />
      <TextField label={t('trader.recon.note')} value={note} onChangeText={setNote} />
      <View style={styles.actions}>
        <View style={styles.flex}><Button variant="secondary" label={t('common.cancel')} onPress={onDone} /></View>
        <View style={styles.flex}><Button label={t('trader.recon.save')} disabled={!(Number(kg) > 0)} loading={save.isPending}
          onPress={() => save.mutate(undefined, { onSuccess: onDone })} testID="classify-save" /></View>
      </View>
      {save.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${save.error.message}`}</AppText> : null}
    </View>
  );
}

function BuyerDeduction({ manifestId, current }: { manifestId: string; current: number }) {
  const { t } = useTranslation();
  const [v, setV] = useState(current ? String(current / 100) : '');
  const save = useTraderMutation((api, paise: number) => api.setBuyerDeduction(manifestId, paise));
  return (
    <Card>
      <TextField testID="buyer-deduction" label={t('trader.recon.buyerDeduction')} value={v} onChangeText={(x) => setV(num(x))} prefix="₹" keyboardType="decimal-pad" />
      <Button variant="secondary" label={t('trader.recon.save')} loading={save.isPending} onPress={() => save.mutate(Math.round(Number(v || 0) * 100))} testID="buyer-deduction-save" />
    </Card>
  );
}

function ProfitTable({ projected, actual }: { projected: ProfitView; actual: ProfitView | null }) {
  const { t } = useTranslation();
  const p = useTheme();
  const rows: [string, (v: ProfitView) => string][] = [
    [t('trader.profit.proceeds'), (v) => formatINR(v.buyerProceedsPaise / 100)],
    [t('trader.profit.suppliers'), (v) => `− ${formatINR(v.supplierPaymentsPaise / 100)}`],
    ...(['pickup', 'freight', 'sorting', 'weighment', 'other'] as CostKind[]).map(
      (k): [string, (v: ProfitView) => string] => [tDynamic(t, `trader.profit.costs.${k}`), (v) => `− ${formatINR(v.costsPaise[k] / 100)}`],
    ),
  ];
  return (
    <Card testID="profit-table">
      <View style={styles.trow}>
        <AppText style={styles.tlabel}>{''}</AppText>
        <AppText variant="bodyStrong" style={styles.tcell}>{t('trader.profit.projected')}</AppText>
        <AppText variant="bodyStrong" style={styles.tcell}>{t('trader.profit.actual')}</AppText>
      </View>
      {rows.map(([label, f]) => (
        <View key={label} style={styles.trow}>
          <AppText style={styles.tlabel}>{label}</AppText>
          <AppText style={styles.tcell}>{f(projected)}</AppText>
          <AppText style={styles.tcell}>{actual ? f(actual) : '—'}</AppText>
        </View>
      ))}
      <View style={[styles.trow, styles.total, { borderTopColor: p.border }]}>
        <AppText variant="title" style={styles.tlabel}>{t('trader.profit.contribution')}</AppText>
        <View style={styles.tcell}><AmountText value={projected.contributionPaise / 100} size="md" /></View>
        <View style={styles.tcell}>{actual ? <AmountText value={actual.contributionPaise / 100} size="md" /> : <AppText>—</AppText>}</View>
      </View>
      <View style={styles.trow}>
        <AppText style={styles.tlabel}>{t('trader.profit.perKg')}</AppText>
        <AppText variant="bodyStrong" style={styles.tcell}>{formatRate(projected.contributionPerKgPaise / 100)}</AppText>
        <AppText variant="bodyStrong" style={styles.tcell} testID="actual-per-kg">{actual ? formatRate(actual.contributionPerKgPaise / 100) : '—'}</AppText>
      </View>
      <View style={styles.trow}>
        <AppText style={styles.tlabel}>{t('trader.profit.breakEven')}</AppText>
        <AppText style={styles.tcell}>{projected.breakEvenRatePaise != null ? formatRate(projected.breakEvenRatePaise / 100) : '—'}</AppText>
        <AppText style={styles.tcell}>{actual?.breakEvenRatePaise != null ? formatRate(actual.breakEvenRatePaise / 100) : '—'}</AppText>
      </View>
    </Card>
  );
}

function AddCost({ poolId }: { poolId: string }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<CostKind>('freight');
  const [amount, setAmount] = useState('');
  const [projected, setProjected] = useState<'planned' | 'paid'>('paid');
  const add = useTraderMutation((api, _: void) =>
    api.addCost(poolId, { kind, amountPaise: Math.round(Number(amount) * 100), projected: projected === 'planned', note: null }, randomUUID()));
  return (
    <Card>
      <AppText variant="bodyStrong">{t('trader.profit.addCost')}</AppText>
      <ChoiceRow options={['pickup', 'freight', 'sorting', 'weighment', 'other'] as const} value={kind} onChange={setKind} label={(k) => tDynamic(t, `trader.profit.costs.${k}`)} testIDPrefix="cost" />
      <ChoiceRow options={['planned', 'paid'] as const} value={projected} onChange={setProjected} label={(k) => t(`trader.profit.${k}`)} testIDPrefix="costtype" />
      <TextField testID="cost-amount" label={t('trader.profit.amount')} value={amount} onChangeText={(v) => setAmount(num(v))} prefix="₹" keyboardType="decimal-pad" />
      <Button variant="secondary" label={t('trader.profit.addCost')} disabled={!(Number(amount) > 0)} loading={add.isPending}
        onPress={() => add.mutate(undefined, { onSuccess: () => setAmount('') })} testID="cost-add" />
    </Card>
  );
}

const styles = StyleSheet.create({
  stepWrap: { flexDirection: 'row', gap: space.sm },
  rail: { width: 28, alignItems: 'center' },
  dot: { width: 28, height: 28, borderRadius: radius.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: space.lg },
  line: { width: 2, flex: 1, marginTop: 2 },
  stepCard: { flex: 1, marginBottom: space.sm, gap: space.xs },
  diffRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
  flex: { flex: 1 },
  form: { gap: space.sm, marginTop: space.sm },
  twoSided: { gap: space.xs, marginTop: space.xs },
  trow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, gap: space.xs },
  tlabel: { flex: 1.3 },
  tcell: { flex: 1, textAlign: 'right', alignItems: 'flex-end' },
  total: { borderTopWidth: 1, paddingTop: space.sm, marginTop: space.xs },
});
