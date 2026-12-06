import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { tDynamic } from '@/i18n/dynamic';
import { activeMaterials, type CatalogueMaterial } from '@/features/catalogue/seed';
import { radius, space, TOUCH_TARGET, useTheme } from '@/theme';
import { AppText } from './AppText';
import { MaterialThumb } from './MaterialThumb';

interface Props {
  /** Grade ids that are selected. */
  selected: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  materials?: CatalogueMaterial[];
}

/** Picks material grades from picture tiles, grouped by material. Only active materials are offered. */
export function MaterialPicker({ selected, onChange, multiple = true, materials = activeMaterials() }: Props) {
  const { t } = useTranslation();
  const toggle = (id: string) => {
    if (!multiple) return onChange([id]);
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
  };
  return (
    <View style={styles.wrap}>
      {materials.map((m) => (
        <View key={m.id} style={styles.group}>
          <AppText variant="bodyStrong">{tDynamic(t, m.labelKey)}</AppText>
          <View style={styles.grid}>
            {m.grades.map((g) => (
              <GradeTile key={g.id} id={g.id} label={tDynamic(t, g.labelKey)} selected={selected.includes(g.id)} onPress={() => toggle(g.id)} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function GradeTile({ id, label, selected, onPress }: { id: string; label: string; selected: boolean; onPress: () => void }) {
  const p = useTheme();
  return (
    <Pressable
      testID={`grade-${id}`}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.tile, { backgroundColor: selected ? p.primary : p.surface, borderColor: selected ? p.primary : p.border }]}
    >
      <MaterialThumb code={id} size={64} />
      <AppText variant="bodyStrong" align="center" color={selected ? p.onPrimary : p.text}>{label}</AppText>
      {selected ? (
        <View style={[styles.tick, { backgroundColor: p.onPrimary }]}>
          <Ionicons name="checkmark" size={16} color={p.primary} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg },
  group: { gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    maxWidth: 180,
    minWidth: 100,
    minHeight: TOUCH_TARGET,
    alignItems: 'center',
    gap: space.xs,
    padding: space.sm,
    borderRadius: radius.lg,
    borderWidth: 2,
  },
  tick: { position: 'absolute', top: space.xs, right: space.xs, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
