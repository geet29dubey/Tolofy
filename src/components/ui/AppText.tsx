import { Text, type TextProps, type TextStyle } from 'react-native';
import { fonts, fontSizes, isDevanagari, useTheme } from '@/theme';

export type TextVariant = 'body' | 'bodyStrong' | 'secondary' | 'title' | 'heading' | 'caption';

interface Props extends TextProps {
  variant?: TextVariant;
  color?: string;
  align?: TextStyle['textAlign'];
}

/**
 * Base text. Picks Hind automatically for Devanagari strings so Hindi is never
 * rendered in a Latin font. Scales with system font size (allowFontScaling).
 */
export function AppText({ variant = 'body', color, align, style, children, ...rest }: Props) {
  const p = useTheme();
  const raw = typeof children === 'string' ? children : Array.isArray(children) ? children.join('') : '';
  const hindi = isDevanagari(raw);
  const v = variantStyle(variant, hindi);
  return (
    <Text
      allowFontScaling
      maxFontSizeMultiplier={1.6}
      style={[
        v,
        { color: color ?? (variant === 'secondary' ? p.textSecondary : p.text), textAlign: align },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}

function variantStyle(variant: TextVariant, hindi: boolean): TextStyle {
  switch (variant) {
    case 'heading':
      return { fontFamily: hindi ? fonts.hindiBold : fonts.headingBold, fontSize: fontSizes.heading, lineHeight: hindi ? 38 : 32 };
    case 'title':
      return { fontFamily: hindi ? fonts.hindiBold : fonts.heading, fontSize: fontSizes.title, lineHeight: hindi ? 32 : 28 };
    case 'bodyStrong':
      return { fontFamily: hindi ? fonts.hindiBold : fonts.bodyMedium, fontSize: fontSizes.body, lineHeight: hindi ? 26 : 22 };
    case 'caption':
      return { fontFamily: hindi ? fonts.hindi : fonts.body, fontSize: fontSizes.caption, lineHeight: hindi ? 22 : 18 };
    case 'secondary':
    case 'body':
    default:
      return { fontFamily: hindi ? fonts.hindi : fonts.body, fontSize: fontSizes.body, lineHeight: hindi ? 26 : 22 };
  }
}
