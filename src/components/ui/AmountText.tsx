import { fonts, fontSizes, useTheme } from '@/theme';
import { formatINR, formatRate } from '@/lib/format';
import { AppText } from './AppText';

interface Props {
  value: number;
  size?: 'md' | 'lg' | 'xl';
  perKg?: boolean;
  /** Adds "(sample)" for demo or seeded figures. */
  sample?: boolean;
  sampleLabel?: string;
}

const sizeMap = { md: fontSizes.bodyLarge, lg: fontSizes.numeral, xl: fontSizes.numeralLarge } as const;

/** Money figure in copper (taambaDeep on light, taamba on dark), Outfit 700. */
export function AmountText({ value, size = 'lg', perKg, sample, sampleLabel = '(sample)' }: Props) {
  const p = useTheme();
  const text = perKg ? formatRate(value) : formatINR(value);
  return (
    <AppText
      style={{ fontFamily: fonts.headingBold, fontSize: sizeMap[size], lineHeight: sizeMap[size] * 1.2 }}
      color={p.value}
      accessibilityLabel={sample ? `${text} ${sampleLabel}` : text}
    >
      {text}
      {sample ? <AppText variant="caption" color={p.textSecondary}>{` ${sampleLabel}`}</AppText> : null}
    </AppText>
  );
}
