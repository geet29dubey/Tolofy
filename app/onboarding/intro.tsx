import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { useSessionStore } from '@/stores/session';
import { colors, radius, space, useTheme } from '@/theme';

const CARDS = [
  { icon: 'book', title: 'intro.c1Title', body: 'intro.c1Body' },
  { icon: 'receipt', title: 'intro.c2Title', body: 'intro.c2Body' },
  { icon: 'hand-left', title: 'intro.c3Title', body: 'intro.c3Body' },
] as const;

export default function IntroScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const markIntroSeen = useSessionStore((s) => s.markIntroSeen);
  const [i, setI] = useState(0);
  const card = CARDS[i] ?? CARDS[0];
  const last = i === CARDS.length - 1;

  const finish = () => {
    markIntroSeen();
    router.replace('/home');
  };

  return (
    <Screen
      footer={
        <Button label={last ? t('intro.start') : t('intro.next')} onPress={last ? finish : () => setI(i + 1)} testID="intro-next" />
      }
    >
      <AppText variant="title" color={colors.taambaDeep} align="center">{t('common.tagline')}</AppText>
      <Card style={styles.card}>
        <Ionicons name={card.icon} size={72} color={p.illustration} />
        <AppText variant="heading" align="center">{t(card.title)}</AppText>
        <AppText variant="body" align="center">{t(card.body)}</AppText>
      </Card>
      <View style={styles.dots} accessibilityLabel={`${i + 1} / ${CARDS.length}`}>
        {CARDS.map((c, idx) => (
          <View key={c.title} style={[styles.dot, { backgroundColor: idx === i ? p.primary : p.surface }]} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: space.lg, paddingVertical: space.xxl },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  dot: { width: 12, height: 12, borderRadius: radius.pill },
});
