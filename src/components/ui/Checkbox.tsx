import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, space, TOUCH_TARGET, useTheme } from '@/theme';
import { AppText } from './AppText';

interface Props {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
  testID?: string;
}

export function Checkbox({ label, checked, onChange, hint, testID }: Props) {
  const p = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      aria-checked={checked}
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={() => onChange(!checked)}
      style={styles.row}
    >
      <View style={[styles.box, { borderColor: p.primary, backgroundColor: checked ? p.primary : 'transparent' }]}>
        {checked ? <Ionicons name="checkmark" size={22} color={p.onPrimary} /> : null}
      </View>
      <View style={styles.text}>
        <AppText variant="bodyStrong">{label}</AppText>
        {hint ? <AppText variant="secondary">{hint}</AppText> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TOUCH_TARGET },
  box: { width: 30, height: 30, borderRadius: radius.sm, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
});
