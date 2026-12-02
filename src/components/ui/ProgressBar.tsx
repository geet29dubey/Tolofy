import { StyleSheet, View } from 'react-native';
import { colors, radius, space, useTheme } from '@/theme';
import { AppText } from './AppText';

interface Props {
  value: number;
  target: number;
  label: string;
  /** Amber while the pool is still filling; green once it is confirmed. */
  pending?: boolean;
  testID?: string;
}

/** "8.2 of 10 tonnes" progress. The colour is never the only signal: the label always says the numbers. */
export function ProgressBar({ value, target, label, pending = true, testID }: Props) {
  const p = useTheme();
  const pct = target > 0 ? Math.max(0, Math.min(1, value / target)) : 0;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
      style={styles.wrap}
    >
      <View style={[styles.track, { backgroundColor: p.background, borderColor: p.border }]}>
        <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: pending ? colors.amber : colors.hara }]} />
      </View>
      <AppText variant="bodyStrong">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  track: { height: 14, borderRadius: radius.pill, borderWidth: 1, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
