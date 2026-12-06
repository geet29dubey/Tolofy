import type { ImageSourcePropType } from 'react-native';

/**
 * Original Tolofy illustrations for each material and grade (drawn in
 * scripts/illustrations/materials.py). Pictures help people who read slowly
 * find the right material quickly; the text label is always shown as well.
 */
const IMAGES: Record<string, ImageSourcePropType> = {
  paper: require('../../../assets/materials/paper.png'),
  plastic: require('../../../assets/materials/plastic.png'),
  metal: require('../../../assets/materials/metal.png'),
  glass: require('../../../assets/materials/glass.png'),
  akhbaar: require('../../../assets/materials/akhbaar.png'),
  gatta: require('../../../assets/materials/gatta.png'),
  mixed_paper: require('../../../assets/materials/mixed_paper.png'),
  pet_clear: require('../../../assets/materials/pet_clear.png'),
  hdpe_mixed: require('../../../assets/materials/hdpe_mixed.png'),
  pp_mixed: require('../../../assets/materials/pp_mixed.png'),
  iron: require('../../../assets/materials/iron.png'),
  aluminium: require('../../../assets/materials/aluminium.png'),
  copper: require('../../../assets/materials/copper.png'),
  brass: require('../../../assets/materials/brass.png'),
  glass_mixed: require('../../../assets/materials/glass_mixed.png'),
};

/** Picture for a material or grade code, or null for codes without one. */
export const materialImage = (code: string): ImageSourcePropType | null => IMAGES[code] ?? null;
