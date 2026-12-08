import { useTranslation } from 'react-i18next';
import type { Ionicons } from '@expo/vector-icons';
import { StatusChip } from '@/components/ui';
import { tDynamic } from '@/i18n/dynamic';
import { STATE_ICON, STATE_TONE } from './rules';
import type { PickupState } from './types';

/** A pickup status as a word with an icon; colour is never the only signal. */
export function PickupStateChip({ state, waitlisted, testID }: { state: PickupState; waitlisted?: boolean; testID?: string }) {
  const { t } = useTranslation();
  if (waitlisted) return <StatusChip status="pending" icon="list-outline" word={t('household.waitlisted')} testID={testID} />;
  return <StatusChip status={STATE_TONE[state]} icon={STATE_ICON[state] as keyof typeof Ionicons.glyphMap} word={tDynamic(t, `household.states.${state}`)} testID={testID} />;
}
