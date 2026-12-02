import { Pressable, StyleSheet, View } from 'react-native';
import { fonts, radius, space, TOUCH_TARGET, useTheme } from '@/theme';
import { AppText } from './AppText';

interface Props {
  label: string;
  value: string;
  prefix?: string;
  suffix?: string;
  active: boolean;
  onPress: () => void;
  error?: string;
  testID?: string;
}

/** A large read-only number box driven by the on-screen NumberPad. */
export function PadField({ label, value, prefix, suffix, active, onPress, error, testID }: Props) {
  const p = useTheme();
  const shown = value === '' ? '0' : value;
  return (
    <View style={styles.wrap}>
      <AppText variant="bodyStrong">{label}</AppText>
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${prefix ?? ''}${shown} ${suffix ?? ''}`}
        accessibilityState={{ selected: active }}
        style={[
          styles.box,
          { borderColor: error ? p.errorText : active ? p.primary : p.border, borderWidth: active ? 3 : 2, backgroundColor: p.surfaceAlt },
        ]}
      >
        {prefix ? <AppText variant="title" color={p.textSecondary}>{prefix}</AppText> : null}
        <AppText style={[styles.num, { color: value === '' ? p.textSecondary : p.value }]}>{shown}</AppText>
        {suffix ? <AppText variant="bodyStrong" color={p.textSecondary}>{suffix}</AppText> : null}
      </Pressable>
      {error ? <AppText variant="bodyStrong" color={p.errorText} accessibilityRole="alert">{`⚠ ${error}`}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs, flex: 1 },
  box: { minHeight: TOUCH_TARGET + 16, borderRadius: radius.md, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  num: { fontFamily: fonts.headingBold, fontSize: 30, lineHeight: 38, flex: 1 },
});
