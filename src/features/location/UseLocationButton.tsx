import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText, Button } from '@/components/ui';
import { tDynamic } from '@/i18n/dynamic';
import { useTheme } from '@/theme';
import { getCurrentPlace, PlaceError, type Place } from './currentPlace';

/**
 * "Use my current location": fills the address fields once, on tap. Typing the
 * address by hand always works too; this only saves effort.
 */
export function UseLocationButton({ onPlace, testID = 'use-location' }: { onPlace: (p: Place) => void; testID?: string }) {
  const { t, i18n } = useTranslation();
  const p = useTheme();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);

  const go = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const place = await getCurrentPlace(i18n.language === 'en' ? 'en' : 'hi');
      onPlace(place);
      setMsg({ text: place.pincode ? t('location.filled') : t('location.noPincode'), error: !place.pincode });
    } catch (e) {
      const code = e instanceof PlaceError ? e.code : 'failed';
      setMsg({ text: tDynamic(t, `location.errors.${code}`), error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="secondary" icon="locate" label={t('location.useCurrent')} onPress={() => void go()} loading={busy} testID={testID} />
      {msg ? <AppText variant={msg.error ? 'bodyStrong' : 'secondary'} color={msg.error ? p.errorText : undefined} testID={`${testID}-msg`}>{msg.text}</AppText> : null}
      <AppText variant="secondary">{t('location.privacy')}</AppText>
    </>
  );
}
