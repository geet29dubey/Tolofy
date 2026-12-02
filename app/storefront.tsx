import { useRef, useState, type ComponentRef } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Checkbox, Chip, MaterialPicker, Screen, SyncBadge, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import type { Storefront } from '@/features/ledger/types';
import { shareReceiptImage } from '@/features/receipts/share';
import { useSaveStorefront, useStorefront } from '@/features/storefront/hooks';
import { previewOf } from '@/features/storefront/model';
import { makeSlug } from '@/features/storefront/slug';
import { StorefrontView } from '@/features/storefront/StorefrontView';
import { newId } from '@/db/ids';
import { tDynamic } from '@/i18n/dynamic';
import { normaliseIndianMobile } from '@/lib/format';
import { storefrontUrl } from '@/lib/links';
import { useSessionStore } from '@/stores/session';
import { colors, space, useTheme } from '@/theme';

type Draft = Omit<Storefront, 'syncState' | 'updatedAt'>;
const DAYS = [1, 2, 3, 4, 5, 6, 0];

export default function StorefrontScreen() {
  const { isLoading, data } = useStorefront();
  if (isLoading) return <Screen topInset={false}>{null}</Screen>;
  return <StorefrontEditor saved={data ?? null} />;
}

function StorefrontEditor({ saved }: { saved: Storefront | null }) {
  const { t } = useTranslation();
  const p = useTheme();
  const profile = useSessionStore((s) => s.profile);
  const phone = useSessionStore((s) => s.phone);
  const save = useSaveStorefront();
  const qrRef = useRef<ComponentRef<typeof View>>(null);
  const [draft, setDraft] = useState<Draft>(
    () =>
      saved ?? {
        id: newId(),
        slug: makeSlug(profile?.name ?? ''),
        published: false,
        displayName: profile?.name ?? '',
        showMaterials: true,
        gradeCodes: profile?.materialIds ?? [],
        zones: profile?.area ? [profile.area] : [],
        pickupDays: [],
        showRates: false, // rates are private unless the owner opts in
        rates: {},
        showPhone: false,
        phone: phone ?? null,
        note: null,
      },
  );
  const [zonesText, setZonesText] = useState(() => draft.zones.join('\n'));
  const [rateText, setRateText] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(draft.rates).map(([g, v]) => [g, String(v / 100)])),
  );

  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const zones = zonesText.split('\n').map((z) => z.trim()).filter(Boolean).slice(0, 20);
  const rates = Object.fromEntries(
    Object.entries(rateText)
      .filter(([g, v]) => draft.gradeCodes.includes(g) && v.trim() !== '' && Number(v) >= 0)
      .map(([g, v]) => [g, Math.round(Number(v) * 100)]),
  );
  const current: Draft = { ...draft, zones, rates, phone: draft.phone ? normaliseIndianMobile(draft.phone) : null };
  const link = storefrontUrl(draft.slug);
  const nameOk = draft.displayName.trim().length >= 2;

  return (
    <Screen
      topInset={false}
      footer={<Button label={t('storefront.save')} onPress={() => nameOk && save.mutate(current)} disabled={!nameOk} loading={save.isPending} testID="storefront-save" />}
    >
      <Stack.Screen options={{ headerShown: true, title: t('storefront.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText variant="secondary">{t('storefront.intro')}</AppText>
      {saved ? <SyncBadge state={saved.syncState} /> : null}

      <Card>
        <Checkbox testID="sf-published" label={t('storefront.published')} checked={draft.published} onChange={(published) => set({ published })} />
        {!draft.published ? <AppText variant="secondary">{t('storefront.unpublishedNote')}</AppText> : null}
      </Card>

      <TextField testID="sf-name" label={t('storefront.name')} value={draft.displayName} onChangeText={(displayName) => set({ displayName })} />

      <Card>
        <Checkbox label={t('storefront.showMaterials')} checked={draft.showMaterials} onChange={(showMaterials) => set({ showMaterials })} />
        {draft.showMaterials ? <MaterialPicker selected={draft.gradeCodes} onChange={(gradeCodes) => set({ gradeCodes })} /> : null}
      </Card>

      <TextField label={t('storefront.zones')} value={zonesText} onChangeText={setZonesText} multiline />

      <Card>
        <AppText variant="bodyStrong">{t('storefront.pickupDays')}</AppText>
        <View style={styles.chips}>
          {DAYS.map((d) => (
            <Chip key={d} label={tDynamic(t, `storefront.days.${d}`)} selected={draft.pickupDays.includes(d)}
              onPress={() => set({ pickupDays: draft.pickupDays.includes(d) ? draft.pickupDays.filter((x) => x !== d) : [...draft.pickupDays, d] })} />
          ))}
        </View>
      </Card>

      <Card>
        <Checkbox testID="sf-show-rates" label={t('storefront.showRates')} hint={t('storefront.ratesNote')} checked={draft.showRates} onChange={(showRates) => set({ showRates })} />
        {draft.showRates
          ? draft.gradeCodes.map((g) => (
              <TextField key={g} testID={`sf-rate-${g}`} label={t('storefront.rateFor', { material: gradeLabel(t, g) })} prefix="₹" keyboardType="decimal-pad"
                value={rateText[g] ?? ''} onChangeText={(v) => setRateText({ ...rateText, [g]: v.replace(/[^\d.]/g, '') })} />
            ))
          : null}
      </Card>

      <Card>
        <Checkbox testID="sf-show-phone" label={t('storefront.showPhone')} checked={draft.showPhone} onChange={(showPhone) => set({ showPhone })} />
        {draft.showPhone ? (
          <TextField label={t('storefront.phone')} value={draft.phone?.replace('+91', '') ?? ''} prefix="+91" keyboardType="phone-pad" onChangeText={(v) => set({ phone: v })} />
        ) : null}
      </Card>

      <TextField label={t('storefront.note')} value={draft.note ?? ''} onChangeText={(note) => set({ note: note || null })} maxLength={280} multiline />

      <AppText variant="title">{t('storefront.preview')}</AppText>
      <StorefrontView s={previewOf({ ...current, syncState: 'queued', updatedAt: new Date().toISOString() }, profile?.area ?? null)} actions={false} />

      {saved?.published ? (
        <>
          <View ref={qrRef} collapsable={false} style={styles.qrCard} testID="sf-qr">
            <QRCode value={link} size={220} color={colors.hara} backgroundColor={colors.cream} ecl="M" />
            <AppText variant="title" align="center" color={colors.koyla}>{saved.displayName}</AppText>
            <AppText variant="secondary" align="center" color={colors.graphite}>{t('storefront.qrLabel', { name: saved.displayName })}</AppText>
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button icon="qr-code" label={t('storefront.shareQr')} onPress={() => shareReceiptImage(qrRef).catch(() => undefined)} />
            </View>
            <View style={styles.flex}>
              <Button variant="secondary" icon="share-social" label={t('storefront.shareLink')}
                onPress={() => Share.share({ message: t('storefront.shareText', { name: saved.displayName, link }) })} testID="sf-share-link" />
            </View>
          </View>
          <AppText variant="secondary" align="center" selectable testID="sf-link">{link}</AppText>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  qrCard: { alignItems: 'center', gap: space.sm, backgroundColor: colors.cream, padding: space.lg, borderRadius: 16, borderWidth: 2, borderColor: colors.ret },
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
});
