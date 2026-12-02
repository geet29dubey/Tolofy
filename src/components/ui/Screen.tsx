import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { space, useTheme } from '@/theme';
import { OfflineBanner } from './OfflineBanner';

interface Props {
  children: ReactNode;
  /** Primary action pinned to the bottom, within thumb reach. */
  footer?: ReactNode;
  scroll?: boolean;
  /** Set false when a navigator header already handles the top inset. */
  topInset?: boolean;
}

export function Screen({ children, footer, scroll = true, topInset = true }: Props) {
  const p = useTheme();
  const body = <View style={styles.content}>{children}</View>;
  return (
    <SafeAreaView edges={topInset ? ['top', 'bottom'] : ['bottom']} style={[styles.flex, { backgroundColor: p.background }]}>
      <OfflineBanner />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView>
        ) : (
          body
        )}
        {footer ? <View style={[styles.footer, { backgroundColor: p.background }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  content: { flexGrow: 1, padding: space.lg, gap: space.lg },
  footer: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm },
});
