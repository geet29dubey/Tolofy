import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { space, useTheme } from '@/theme';
import { AppText } from './AppText';

interface Props {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  action?: ReactNode;
}

export function EmptyState({ icon = 'leaf-outline', title, body, action }: Props) {
  const p = useTheme();
  return (
    <View style={styles.wrap}>
      {/* sprout is allowed for illustration, never for text */}
      <Ionicons name={icon} size={56} color={p.illustration} accessibilityElementsHidden importantForAccessibility="no" />
      <AppText variant="title" align="center">{title}</AppText>
      {body ? <AppText variant="secondary" align="center">{body}</AppText> : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { alignItems: 'center', gap: space.md, padding: space.xl } });
