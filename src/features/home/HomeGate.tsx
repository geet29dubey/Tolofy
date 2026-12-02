import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, Screen } from '@/components/ui';
import { homeEnabled } from './hooks';

/** Tolofy Home ships switched off (EXPO_PUBLIC_FEATURE_HOME=false); the server refuses Home calls too. */
export function HomeGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  if (!homeEnabled()) return <Screen><EmptyState icon="home-outline" title={t('household.notAvailable')} /></Screen>;
  return <>{children}</>;
}
