import type { TFunction } from 'i18next';

type LooseT = (key: string, options?: Record<string, unknown>) => string;

/**
 * For keys assembled at runtime (catalogue labels, generic labels). Static keys
 * should use `t` directly so TypeScript checks them.
 */
export function tDynamic(t: TFunction, key: string, options?: Record<string, unknown>): string {
  return (t as unknown as LooseT)(key, options);
}
