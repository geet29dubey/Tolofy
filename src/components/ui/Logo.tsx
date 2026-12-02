import { Image, StyleSheet, View } from 'react-native';
import { colors, fonts } from '@/theme';
import { AppText } from './AppText';

interface Props {
  size?: number;
  withWordmark?: boolean;
  /** On dark grounds the logo sits on a solid cream panel; it is never recoloured. */
  onDark?: boolean;
}

const logo = require('../../../assets/brand/tolofy-logo.png') as number;

export function Logo({ size = 96, withWordmark = true, onDark }: Props) {
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="Tolofy">
      <View style={[styles.panel, onDark && { backgroundColor: colors.cream, padding: size * 0.12, borderRadius: size * 0.2 }]}>
        <Image source={logo} style={{ width: size, height: size }} resizeMode="contain" />
      </View>
      {withWordmark ? (
        <AppText
          style={{ fontFamily: fonts.headingBold, fontSize: Math.max(20, size * 0.42), lineHeight: Math.max(26, size * 0.52) }}
          color={onDark ? colors.cream : colors.hara}
        >
          tolofy
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  panel: {},
});
