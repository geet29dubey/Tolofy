import { Linking, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button } from '@/components/ui';
import { formatIndianPhone } from '@/lib/format';
import { telUrl, whatsappUrl } from '@/lib/links';
import { space } from '@/theme';

/** Phone number with Call and WhatsApp buttons. Shown only once an offer is accepted. */
export function ContactActions({ phone, message, testID }: { phone: string | null; message: string; testID?: string }) {
  const { t } = useTranslation();
  if (!phone) return <AppText variant="secondary">{t('market.noPhone')}</AppText>;
  return (
    <View style={styles.wrap}>
      <AppText variant="bodyStrong" testID={testID ? `${testID}-phone` : undefined}>{formatIndianPhone(phone)}</AppText>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button icon="call" label={t('market.call')} onPress={() => void Linking.openURL(telUrl(phone))} testID={testID ? `${testID}-call` : undefined} />
        </View>
        <View style={styles.flex}>
          <Button variant="secondary" icon="logo-whatsapp" label={t('market.whatsapp')}
            onPress={() => void Linking.openURL(whatsappUrl(message, `+91${phone.replace(/\D/g, '').slice(-10)}`))}
            testID={testID ? `${testID}-whatsapp` : undefined} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: space.sm }, row: { flexDirection: 'row', gap: space.sm }, flex: { flex: 1 } });
