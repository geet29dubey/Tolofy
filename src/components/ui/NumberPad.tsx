import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, radius, space, useTheme } from '@/theme';
import { AppText } from './AppText';

interface Props {
  value: string;
  onChange: (next: string) => void;
  /** Maximum digits after the decimal point; 0 hides the decimal key. */
  decimals?: number;
  maxLength?: number;
  deleteLabel?: string;
}

/** Applies one key press to a numeric string. Exported for tests. */
export function applyKey(value: string, key: string, decimals: number, maxLength: number): string {
  if (key === 'del') return value.slice(0, -1);
  if (key === '.') {
    if (decimals === 0 || value.includes('.')) return value;
    return value === '' ? '0.' : `${value}.`;
  }
  if (value.length >= maxLength) return value;
  const [, frac] = value.split('.');
  if (frac !== undefined && frac.length >= decimals) return value;
  if (value === '0') return key;
  return value + key;
}

/** Large-key pad for kg and ₹ entry, usable with a thumb and gloves. */
export function NumberPad({ value, onChange, decimals = 1, maxLength = 9, deleteLabel = 'Delete' }: Props) {
  const p = useTheme();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', decimals > 0 ? '.' : '', '0', 'del'];
  return (
    <View style={styles.grid}>
      {keys.map((k, i) =>
        k === '' ? (
          <View key={`blank-${i}`} style={styles.key} />
        ) : (
          <Pressable
            key={k}
            testID={`numpad-${k}`}
            accessibilityRole="button"
            accessibilityLabel={k === 'del' ? deleteLabel : k}
            onPress={() => onChange(applyKey(value, k, decimals, maxLength))}
            style={({ pressed }) => [styles.key, { backgroundColor: p.surface, opacity: pressed ? 0.7 : 1 }]}
          >
            {k === 'del' ? (
              <Ionicons name="backspace-outline" size={28} color={p.text} />
            ) : (
              <AppText style={{ fontFamily: fonts.headingBold, fontSize: 28, lineHeight: 34 }}>{k}</AppText>
            )}
          </Pressable>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'space-between' },
  key: { width: '31%', height: 60, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
