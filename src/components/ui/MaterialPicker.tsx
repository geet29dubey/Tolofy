import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { tDynamic } from '@/i18n/dynamic';
import { activeMaterials, type CatalogueMaterial } from '@/features/catalogue/seed';
import { space } from '@/theme';
import { AppText } from './AppText';
import { Chip } from './Chip';

interface Props {
  /** Grade ids that are selected. */
  selected: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  materials?: CatalogueMaterial[];
}

/** Picks material grades, grouped by material. Only active materials are offered. */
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
          <View style={styles.chips}>
            {m.grades.map((g) => (
              <Chip
                key={g.id}
                testID={`grade-${g.id}`}
                label={tDynamic(t, g.labelKey)}
                selected={selected.includes(g.id)}
                onPress={() => toggle(g.id)}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg },
  group: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
