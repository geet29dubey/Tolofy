import { fonts, fontSizes, useTheme } from '@/theme';
import { formatKg } from '@/lib/format';
import { AppText } from './AppText';

interface Props {
  kg: number;
  size?: 'md' | 'lg' | 'xl';
}

const sizeMap = { md: fontSizes.bodyLarge, lg: fontSizes.numeral, xl: fontSizes.numeralLarge } as const;

/** Weight figure, one decimal place, Outfit 700 in copper. */
export function WeightText({ kg, size = 'lg' }: Props) {
  const p = useTheme();
  return (
    <AppText
      style={{ fontFamily: fonts.headingBold, fontSize: sizeMap[size], lineHeight: sizeMap[size] * 1.2 }}
      color={p.value}
    >
      {formatKg(kg)}
    </AppText>
  );
}
