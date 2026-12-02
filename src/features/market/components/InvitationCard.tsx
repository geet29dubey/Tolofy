import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, NumberPad, PadField, ProgressBar, StatusChip } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { useLedger } from '@/features/ledger/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatINR, formatRate, formatTonnesOrKg } from '@/lib/format';
import { space, useTheme } from '@/theme';
import { invitationNet } from '../compute';
import { useMarketMutation } from '../hooks';
import type { PoolInvitation } from '../types';

/** A pool invitation with the numbers a collector needs: net after freight and deductions, against their own last sale. */
export function InvitationCard({ inv }: { inv: PoolInvitation }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const { entries } = useLedger();
  const [kg, setKg] = useState(String(inv.committedKg ?? inv.invitedKg));
  const respond = useMarketMutation((api, v: { action: 'accept' | 'decline' | 'withdraw'; kg?: number }) => api.respond(inv.id, v.action, v.kg));

  const kgNum = Math.min(Number(kg || 0), inv.invitedKg);
  const net = invitationNet(kgNum, inv.offeredRatePaise, inv.freightPaisePerKg, inv.expectedDeductionPct);
  // Private comparison: computed on this phone from the user's own ledger, never sent anywhere.
  const lastSale = useMemo(
    () => entries.filter((e) => e.direction === 'sell' && e.gradeCode === inv.gradeCode).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))[0],
    [entries, inv.gradeCode],
  );
  const diffPerKg = lastSale ? net.netPerKgPaise - lastSale.ratePaise : null;
  const open = inv.poolStatus === 'planning';
  const fill = t('market.invite.fills', { done: formatTonnesOrKg(inv.poolCommittedKg), target: formatTonnesOrKg(inv.targetKg) });

  return (
    <Card testID={`invite-${inv.organiserName}`}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <AppText variant="title">{`${gradeLabel(t, inv.gradeCode)}${inv.sample ? ` ${t('common.sample')}` : ''}`}</AppText>
          <AppText variant="secondary">{t('market.invite.from', { name: inv.organiserName })}</AppText>
          <AppText variant="secondary">{t('market.confirmedRecord', { n: inv.verifiedTrades })}</AppText>
        </View>
      </View>
      <StatusChip status={inv.state === 'accepted' ? 'verified' : inv.state === 'invited' ? 'pending' : 'private'} detail={tDynamic(t, `market.status.${inv.state}`)} />
      <ProgressBar value={inv.poolCommittedKg} target={inv.targetKg} label={fill} pending={inv.poolStatus === 'planning'} testID="pool-progress" />
      <AppText variant="secondary">{t('market.invite.consolidation', { date: formatDate(inv.consolidationDate, lang) })}</AppText>

      <View style={styles.lines}>
        <Line label={t('market.invite.offered')} value={formatRate(inv.offeredRatePaise / 100)} />
        <Line label={t('market.invite.freight')} value={`− ${formatINR(net.freightPaise / 100)}`} />
        <Line label={`${t('market.invite.deduction')} (${inv.expectedDeductionPct}%)`} value={`− ${formatINR(net.deductionPaise / 100)}`} />
        <View style={styles.netRow}>
          <AppText variant="title">{t('market.invite.netToYou')}</AppText>
          <AmountText value={net.netPaise / 100} size="lg" />
        </View>
        <AppText variant="secondary" align="right">{t('market.invite.perKg', { rate: formatRate(net.netPerKgPaise / 100) })}</AppText>
        {lastSale && diffPerKg !== null ? (
          <>
            <AppText variant="secondary">{t('market.invite.vsLocal', { rate: formatRate(lastSale.ratePaise / 100), date: formatDate(lastSale.occurredAt, lang) })}</AppText>
            <AppText variant="bodyStrong" color={diffPerKg >= 0 ? p.success : p.errorText}>
              {diffPerKg >= 0
                ? `▲ ${t('market.invite.better', { amount: formatRate(diffPerKg / 100) })}`
                : `▼ ${t('market.invite.worse', { amount: formatRate(-diffPerKg / 100) })}`}
            </AppText>
          </>
        ) : (
          <AppText variant="secondary">{t('market.invite.noLocal')}</AppText>
        )}
      </View>

      {!open ? <AppText variant="bodyStrong">{t('market.invite.locked')}</AppText> : null}
      {open && inv.state !== 'accepted' ? (
        <>
          <PadField testID="invite-kg" label={t('market.invite.commit')} value={kg} suffix="kg" active onPress={() => undefined}
            error={kgNum <= 0 || Number(kg) > inv.invitedKg ? `≤ ${formatTonnesOrKg(inv.invitedKg)}` : undefined} />
          <NumberPad value={kg} onChange={setKg} decimals={1} />
          <Button label={t('market.invite.accept', { kg: formatTonnesOrKg(kgNum) })} disabled={kgNum <= 0 || Number(kg) > inv.invitedKg}
            loading={respond.isPending && respond.variables?.action === 'accept'} onPress={() => respond.mutate({ action: 'accept', kg: kgNum })} testID="invite-accept" />
          {inv.state === 'invited' ? (
            <Button variant="secondary" label={t('market.invite.decline')} onPress={() => respond.mutate({ action: 'decline' })} testID="invite-decline" />
          ) : null}
        </>
      ) : null}
      {open && inv.state === 'accepted' ? (
        <Button variant="secondary" label={t('market.invite.withdraw')} onPress={() => respond.mutate({ action: 'withdraw' })} testID="invite-withdraw" />
      ) : null}
      <AppText variant="secondary">{t('market.invite.freedom')}</AppText>
    </Card>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <AppText style={styles.flex}>{label}</AppText>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  lines: { gap: space.xs, marginVertical: space.sm },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  netRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.xs },
});
