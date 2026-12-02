import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, space, TOUCH_TARGET, useTheme } from '@/theme';
import { AppText } from './AppText';

interface Props {
  label: string;
  /** Optional second-language line shown under the label. */
  subLabel?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

export function Button({ label, subLabel, icon, onPress, variant = 'primary', disabled, loading, accessibilityHint, testID }: Props) {
  const p = useTheme();
  const fill = variant === 'primary' ? p.primary : variant === 'danger' ? p.error : 'transparent';
  const fg = variant === 'primary' ? p.onPrimary : variant === 'danger' ? p.onError : p.primary;
  const inactive = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      // With two-language labels the visible text is the accessible name (screen readers read both lines).
      accessibilityLabel={subLabel ? undefined : label || accessibilityHint}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: fill,
          borderColor: variant === 'secondary' ? p.primary : fill,
          opacity: inactive ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.labels}>
          <View style={styles.main}>
            {icon ? <Ionicons name={icon} size={22} color={fg} accessibilityElementsHidden /> : null}
            <AppText variant="bodyStrong" color={fg} align="center">{label}</AppText>
          </View>
          {subLabel ? <AppText variant="bodyStrong" color={fg} align="center">{subLabel}</AppText> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TOUCH_TARGET + 8,
    borderRadius: radius.md,
    borderWidth: 2,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labels: { alignItems: 'center' },
  main: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
