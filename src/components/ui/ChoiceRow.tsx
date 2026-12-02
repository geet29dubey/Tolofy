import { StyleSheet, View } from 'react-native';
import { space } from '@/theme';
import { Chip } from './Chip';

interface Props<T extends string> {
  options: readonly T[];
  value: T | null;
  onChange: (v: T) => void;
  label: (v: T) => string;
  testIDPrefix?: string;
}

/** Single-choice row of large chips. */
export function ChoiceRow<T extends string>({ options, value, onChange, label, testIDPrefix }: Props<T>) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {options.map((o) => (
        <Chip key={o} label={label(o)} selected={value === o} onPress={() => onChange(o)} testID={testIDPrefix ? `${testIDPrefix}-${o}` : undefined} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } });
