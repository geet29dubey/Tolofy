/**
 * Local mirror of the seeded catalogue (supabase/seed.sql) so material pickers
 * work offline on first launch. The server catalogue is the source of truth and
 * is versioned; this list is replaced when it syncs.
 */
export type MaterialStatus = 'active' | 'disabled' | 'restricted';

export interface CatalogueMaterial {
  id: string;
  labelKey: `materials.${string}`;
  status: MaterialStatus;
  grades: { id: string; labelKey: `materials.${string}` }[];
}

export const CATALOGUE_VERSION = 1;

export const seedCatalogue: CatalogueMaterial[] = [
  {
    id: 'paper',
    labelKey: 'materials.paper',
    status: 'active',
    grades: [
      { id: 'akhbaar', labelKey: 'materials.akhbaar' },
      { id: 'gatta', labelKey: 'materials.gatta' },
      { id: 'mixed_paper', labelKey: 'materials.mixed_paper' },
    ],
  },
  {
    id: 'plastic',
    labelKey: 'materials.plastic',
    status: 'active',
    grades: [
      { id: 'pet_clear', labelKey: 'materials.pet_clear' },
      { id: 'hdpe_mixed', labelKey: 'materials.hdpe_mixed' },
      { id: 'pp_mixed', labelKey: 'materials.pp_mixed' },
    ],
  },
  {
    id: 'metal',
    labelKey: 'materials.metal',
    status: 'active',
    grades: [
      { id: 'iron', labelKey: 'materials.iron' },
      { id: 'aluminium', labelKey: 'materials.aluminium' },
      { id: 'copper', labelKey: 'materials.copper' },
      { id: 'brass', labelKey: 'materials.brass' },
    ],
  },
  {
    id: 'glass',
    labelKey: 'materials.glass',
    status: 'active',
    grades: [{ id: 'glass_mixed', labelKey: 'materials.glass_mixed' }],
  },
];

export const activeMaterials = (): CatalogueMaterial[] =>
  seedCatalogue.filter((m) => m.status === 'active');
