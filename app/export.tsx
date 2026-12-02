import { useState } from 'react';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, ChoiceRow, Screen } from '@/components/ui';
import { getLocalDb } from '@/db';
import { gradeLabel } from '@/features/catalogue/labels';
import { dataExportJson, ledgerCsv, ledgerHtml, ledgerSummary, type Period } from '@/features/export/build';
import { sharePdfFromHtml, shareTextFile } from '@/features/export/share';
import { useLedger } from '@/features/ledger/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

const stamp = () => new Date().toISOString().slice(0, 10);

export default function ExportScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const { all, payments, customers } = useLedger();
  const { profile, consents } = useSessionStore();
  const [period, setPeriod] = useState<Period>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const count = ledgerSummary(all, period).entries.length;

  const run = (key: string, fn: () => Promise<void>) => async () => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('exportData.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText>{t('exportData.intro')}</AppText>
      <Card>
        <AppText variant="bodyStrong">{t('exportData.period')}</AppText>
        <ChoiceRow options={['all', 'this_month', 'last_30'] as const} value={period} onChange={setPeriod} label={(x) => tDynamic(t, `exportData.periods.${x}`)} testIDPrefix="period" />
        <AppText variant="secondary">{t('exportData.summary', { count })}</AppText>
      </Card>
      <Button icon="document-text" label={t('exportData.csv')} loading={busy === 'csv'} testID="export-csv"
        onPress={run('csv', () => shareTextFile(`tolofy-hisaab-${stamp()}.csv`, ledgerCsv(all, payments, period), 'text/csv'))} />
      <Button variant="secondary" icon="print" label={t('exportData.pdf')} loading={busy === 'pdf'} testID="export-pdf"
        onPress={run('pdf', () =>
          sharePdfFromHtml(
            ledgerHtml(all, period, {
              title: t('exportData.pdfTitle'),
              business: profile?.name ?? '',
              buy: t('ledger.buy'),
              sell: t('ledger.sell'),
              sample: t('common.sample'),
              cols: (['date', 'type', 'who', 'material', 'weight', 'rate', 'net'] as const).map((c) => t(`exportData.cols.${c}`)),
              generated: t('exportData.generated'),
            }, (code) => gradeLabel(t, code)),
          ),
        )} />
      <Button variant="secondary" icon="download" label={t('exportData.json')} loading={busy === 'json'} testID="export-json"
        onPress={run('json', async () => {
          const storefront = await (await getLocalDb()).repo.getStorefront();
          await shareTextFile(`tolofy-data-${stamp()}.json`, dataExportJson({ profile, consents, customers, entries: all, payments, storefront }), 'application/json');
        })} />
    </Screen>
  );
}
