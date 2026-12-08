import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, radius, space } from '@/theme';
import { AppText } from './AppText';

export type Status = 'verified' | 'pending' | 'dispute' | 'private';

const map: Record<Status, { bg: string; fg: string; icon: keyof typeof Ionicons.glyphMap }> = {
  verified: { bg: colors.hara, fg: colors.cream, icon: 'checkmark-circle' },
  pending: { bg: colors.amber, fg: colors.koyla, icon: 'time' },
  dispute: { bg: colors.brick, fg: colors.cream, icon: 'alert-circle' },
  private: { bg: colors.ret, fg: colors.koyla, icon: 'lock-closed' },
};

interface Props {
  status: Status;
  /** Extra detail after the status word, e.g. "load fills at 8.2 of 10 tonnes". */
  detail?: string;
  /** Replaces the status word when the generic one would mislead (e.g. a classified difference is not a two-sided confirmation). */
  word?: string;
  /** Replaces the status icon with a more specific one (still paired with the word). */
  icon?: keyof typeof Ionicons.glyphMap;
  testID?: string;
}

/** A status colour always comes with an icon and a word. */
export function StatusChip({ status, detail, word: wordOverride, icon, testID }: Props) {
  const { t } = useTranslation();
  const s = map[status];
  const word = wordOverride ?? t(`common.status.${status}`);
  return (
    <View
      accessible
      testID={testID}
      accessibilityLabel={detail ? `${word}. ${detail}` : word}
      style={[styles.chip, { backgroundColor: s.bg, borderColor: status === 'private' ? colors.graphite : s.bg }]}
    >
      <Ionicons name={icon ?? s.icon} size={18} color={s.fg} />
      <AppText variant="bodyStrong" color={s.fg}>
        {detail ? `${word} · ${detail}` : word}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'flex-start',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    minHeight: 32,
  },
});
