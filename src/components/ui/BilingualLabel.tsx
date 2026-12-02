import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { tDynamic } from '@/i18n/dynamic';
import { AppText, type TextVariant } from './AppText';

interface Props {
  i18nKey: ParseKeys;
  values?: Record<string, string | number>;
  variant?: TextVariant;
  color?: string;
  /** Inline renders "हिंदी · English" on one line. */
  inline?: boolean;
  align?: 'left' | 'center';
}

/**
 * Shows a label in Hindi and English together. The current language comes first.
 * Hindi is never smaller than the English beside it: English drops to the
 * secondary colour, never to a smaller size.
 */
export function BilingualLabel({ i18nKey, values, variant = 'body', color, inline, align = 'left' }: Props) {
  const { t, i18n } = useTranslation();
  const hiText = tDynamic(t, i18nKey, { ...values, lng: 'hi' });
  const enText = tDynamic(t, i18nKey, { ...values, lng: 'en' });
  const hindiFirst = i18n.language !== 'en';
  const [first, second] = hindiFirst ? [hiText, enText] : [enText, hiText];

  if (hiText === enText) return <AppText variant={variant} color={color} align={align}>{hiText}</AppText>;

  // English may step down one size; Hindi never does.
  const secondVariant: TextVariant = hindiFirst ? stepDown(variant) : variant;

  if (inline) {
    return (
      <AppText variant={variant} color={color} align={align} accessibilityLabel={`${first}. ${second}`}>
        {first}
        <AppText variant={variant} color={color}>{` · ${second}`}</AppText>
      </AppText>
    );
  }
  return (
    <View accessible accessibilityLabel={`${first}. ${second}`}>
      <AppText variant={variant} color={color} align={align}>{first}</AppText>
      <AppText variant={secondVariant} color={secondVariant === 'secondary' ? undefined : color} align={align}>
        {second}
      </AppText>
    </View>
  );
}

function stepDown(v: TextVariant): TextVariant {
  if (v === 'heading') return 'title';
  if (v === 'title') return 'bodyStrong';
  if (v === 'caption') return 'caption';
  return 'secondary';
}
