import { Image, StyleSheet, View } from 'react-native';
import { materialImage } from '@/features/catalogue/images';
import { radius, useTheme } from '@/theme';

/** Small decorative picture of a material or grade. The name is always shown next to it as text. */
export function MaterialThumb({ code, size = 56 }: { code: string; size?: number }) {
  const p = useTheme();
  const src = materialImage(code);
  if (!src) return <View style={[styles.box, { width: size, height: size, backgroundColor: p.surface }]} />;
  return (
    <Image source={src} style={[styles.box, { width: size, height: size }]} accessible={false} accessibilityElementsHidden
      importantForAccessibility="no" resizeMode="cover" alt="" />
  );
}

const styles = StyleSheet.create({ box: { borderRadius: radius.md } });
