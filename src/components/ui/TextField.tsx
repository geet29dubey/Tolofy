import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { fonts, fontSizes, radius, space, TOUCH_TARGET, useTheme } from '@/theme';
import { AppText } from './AppText';

interface Props extends TextInputProps {
  label: string;
  error?: string;
  prefix?: string;
  large?: boolean;
}

export function TextField({ label, error, prefix, large, style, ...rest }: Props) {
  const p = useTheme();
  return (
    <View style={styles.wrap}>
      <AppText variant="bodyStrong">{label}</AppText>
      <View style={[styles.box, { borderColor: error ? p.errorText : p.border, backgroundColor: p.surfaceAlt }]}>
        {prefix ? <AppText variant="bodyStrong" color={p.textSecondary}>{prefix}</AppText> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={p.textSecondary}
          allowFontScaling
          style={[
            styles.input,
            { color: p.text, fontFamily: large ? fonts.headingBold : fonts.body, fontSize: large ? fontSizes.numeral : fontSizes.bodyLarge },
            style,
          ]}
          {...rest}
        />
      </View>
      {error ? (
        <AppText variant="bodyStrong" color={p.errorText} accessibilityRole="alert">{`⚠ ${error}`}</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  box: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 2, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: TOUCH_TARGET + 8 },
  input: { flex: 1, paddingVertical: space.sm },
});
