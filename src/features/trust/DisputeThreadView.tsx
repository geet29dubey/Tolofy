import { Linking, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, Button, StatusChip } from '@/components/ui';
import { tDynamic } from '@/i18n/dynamic';
import { formatDateTime } from '@/lib/format';
import { colors, space, useTheme } from '@/theme';
import { evidenceUrl } from './evidence';
import type { DisputeEvent, DisputeStatus } from './types';

export function DisputeStatusChip({ status }: { status: DisputeStatus }) {
  const { t } = useTranslation();
  const word = tDynamic(t, `trust.status.${status}`);
  if (status === 'resolved') return <StatusChip status="verified" word={word} />;
  if (status === 'withdrawn') return <StatusChip status="private" word={word} />;
  return <StatusChip status="dispute" word={word} />;
}

/**
 * Full, append-only history of a dispute. On public pages the reader is the counterparty
 * (`viewer="counterparty"`): their own steps read "You…", the business's steps show its name.
 */
export function DisputeThreadView({ events, light, viewer = 'owner', businessName }: {
  events: DisputeEvent[]; light?: boolean; viewer?: 'owner' | 'counterparty'; businessName?: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const fg = light ? colors.koyla : p.text;
  const sub = light ? colors.graphite : p.textSecondary;
  const who = (actor: DisputeEvent['actor']) =>
    viewer === 'owner' ? tDynamic(t, `trust.actor.${actor}`) : actor === 'counterparty' ? t('trust.actor.owner') : (businessName ?? tDynamic(t, 'trust.actor.counterparty'));
  return (
    <View style={styles.wrap} accessibilityLabel={t('trust.thread')}>
      {events.map((e, i) => (
        <View key={i} style={styles.row}>
          <Ionicons name={e.actor === 'owner' ? 'storefront-outline' : 'person-outline'} size={20} color={sub} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong" color={fg}>{`${who(e.actor)} ${tDynamic(t, `trust.kind.${e.kind}`)}`}</AppText>
            {e.note ? <AppText color={fg}>{e.note}</AppText> : null}
            {e.evidencePath ? (
              <Button variant="secondary" icon="image-outline" label={t('trust.photoAttached')}
                onPress={async () => { const u = await evidenceUrl(e.evidencePath!); if (u) void Linking.openURL(u); }} />
            ) : e.hasEvidence ? <AppText variant="secondary" color={sub}>{`📎 ${t('trust.photoAttached')}`}</AppText> : null}
            <AppText variant="secondary" color={sub}>{formatDateTime(e.at, lang)}</AppText>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  flex: { flex: 1, gap: 2 },
});
