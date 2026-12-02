import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { BilingualLabel, EmptyState, Screen } from '@/components/ui';

/** Shell for tabs whose feature lands in a later phase. */
export function PlaceholderScreen({ titleKey }: { titleKey: ParseKeys }) {
  const { t } = useTranslation();
  return (
    <Screen topInset={false}>
      <BilingualLabel i18nKey={titleKey} variant="heading" />
      <EmptyState icon="hammer-outline" title={t('placeholder.title')} body={t('placeholder.body')} />
    </Screen>
  );
}
