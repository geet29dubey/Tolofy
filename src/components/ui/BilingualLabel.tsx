import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { tDynamic } from '@/i18n/dynamic';
import { AppText, type TextVariant } from './AppText';

interface Props {
  i18nKey: ParseKeys;
  values?: Record<string, string | number>;
  variant?: TextVariant;
  color?: string;
  /** Kept for call sites written for the earlier two-language layout; no effect now. */
  inline?: boolean;
  align?: 'left' | 'center';
}

/**
 * A heading or label in the language the person chose. Earlier versions showed
 * Hindi and English together; the app now follows the selected language only.
 * The language toggle in the header switches every screen.
 */
export function BilingualLabel({ i18nKey, values, variant = 'body', color, align = 'left' }: Props) {
  const { t } = useTranslation();
  return <AppText variant={variant} color={color} align={align}>{tDynamic(t, i18nKey, values)}</AppText>;
}
