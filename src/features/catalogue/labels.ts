import type { TFunction } from 'i18next';
import { tDynamic } from '@/i18n/dynamic';
import { seedCatalogue } from './seed';

/** Localised name for a grade code, falling back to the code itself. */
export function gradeLabel(t: TFunction, code: string): string {
  for (const m of seedCatalogue) {
    const g = m.grades.find((x) => x.id === code);
    if (g) return tDynamic(t, g.labelKey);
  }
  return code;
}
