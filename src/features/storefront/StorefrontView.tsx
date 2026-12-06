import { Linking, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Card, Logo, MaterialThumb } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatRate } from '@/lib/format';
import { whatsappUrl } from '@/lib/links';
import { colors, radius, space } from '@/theme';
import type { PublicStorefront } from './model';

/** The public storefront card. Always on the light palette, like receipts. */
export function StorefrontView({ s, actions = true }: { s: PublicStorefront; actions?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const rateEntries = Object.entries(s.rates);
  return (
    <View style={styles.card} testID="storefront-view">
      <Logo size={36} />
      <AppText variant="heading" color={colors.koyla}>{s.displayName}</AppText>
      {s.area ? <AppText variant="secondary" color={colors.graphite}>{s.area}</AppText> : null}
      {s.note ? <AppText color={colors.koyla}>{s.note}</AppText> : null}

      {s.materials.length > 0 ? (
        <Section titleKey="storefront.collects">
          <View style={styles.chips}>
            {s.materials.map((m) => (
              <View key={m.code} style={styles.chip}>
                <MaterialThumb code={m.code} size={36} />
                <AppText variant="bodyStrong" color={colors.koyla}>{localName(t, m.code, m.name)}</AppText>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {s.zones.length > 0 ? (
        <Section titleKey="storefront.serves">
          <AppText color={colors.koyla}>{s.zones.join(' · ')}</AppText>
        </Section>
      ) : null}

      {s.pickupDays.length > 0 ? (
        <Section titleKey="storefront.pickup">
          <AppText color={colors.koyla}>{[...s.pickupDays].sort().map((d) => tDynamic(t, `storefront.days.${d}`)).join(' · ')}</AppText>
        </Section>
      ) : null}

      {rateEntries.length > 0 ? (
        <Section titleKey="storefront.rates">
          {rateEntries.map(([code, paise]) => (
            <View key={code} style={styles.rateRow}>
              <AppText color={colors.koyla}>{localName(t, code, s.materials.find((m) => m.code === code)?.name)}</AppText>
              <AppText variant="bodyStrong" color={colors.taambaDeep}>
                {`${formatRate(paise / 100)}${s.sample ? ` ${t('common.sample')}` : ''}`}
              </AppText>
            </View>
          ))}
          <AppText variant="secondary" color={colors.graphite}>{t('storefront.publicRatesNote', { name: s.displayName })}</AppText>
          {s.ratesUpdatedAt ? <AppText variant="secondary" color={colors.graphite}>{t('storefront.updated', { date: formatDate(s.ratesUpdatedAt, lang) })}</AppText> : null}
        </Section>
      ) : null}

      {actions && s.phone ? (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button icon="call" label={t('storefront.call')} onPress={() => Linking.openURL(`tel:${s.phone}`)} />
          </View>
          <View style={styles.flex}>
            <Button variant="secondary" icon="logo-whatsapp" label={t('storefront.whatsapp')} onPress={() => Linking.openURL(whatsappUrl('Namaste', s.phone))} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Section({ titleKey, children }: { titleKey: 'storefront.collects' | 'storefront.serves' | 'storefront.pickup' | 'storefront.rates'; children: React.ReactNode }) {
  return (
    <Card style={styles.section}>
      <BilingualLabel i18nKey={titleKey} variant="bodyStrong" inline color={colors.koyla} />
      {children}
    </Card>
  );
}

/** Name in the app's language; the server's stored name only for grades the app does not know yet. */
function localName(t: Parameters<typeof gradeLabel>[0], code: string, serverName?: string | null): string {
  const local = gradeLabel(t, code);
  return local !== code ? local : (serverName ?? code);
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.cream, borderColor: colors.ret, borderWidth: 2, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  section: { backgroundColor: colors.ret, gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.cream, borderRadius: radius.pill, paddingLeft: space.xs, paddingRight: space.md, paddingVertical: space.xs },
  rateRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  actions: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
});
