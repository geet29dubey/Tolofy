import type { Storefront } from '@/features/ledger/types';

/** What a visitor sees. Built from the owner's local storefront (preview) or get_public_storefront(slug). */
export interface PublicStorefront {
  slug: string;
  displayName: string;
  area: string | null;
  zones: string[];
  pickupDays: number[];
  note: string | null;
  materials: { code: string; name?: string }[];
  rates: Record<string, number>;
  ratesUpdatedAt: string | null;
  phone: string | null;
  sample?: boolean;
}

/** Applies the same opt-in rules as the server, so the preview never shows more than the public page. */
export function previewOf(sf: Storefront, area: string | null): PublicStorefront {
  const listed = sf.showMaterials ? sf.gradeCodes : [];
  return {
    slug: sf.slug,
    displayName: sf.displayName,
    area,
    zones: sf.zones,
    pickupDays: sf.pickupDays,
    note: sf.note,
    materials: listed.map((code) => ({ code })),
    rates: sf.showRates ? Object.fromEntries(Object.entries(sf.rates).filter(([g]) => sf.gradeCodes.includes(g))) : {},
    ratesUpdatedAt: sf.showRates ? sf.updatedAt : null,
    phone: sf.showPhone ? sf.phone : null,
  };
}

export interface PublicStorefrontJson {
  slug: string;
  display_name: string;
  area: string | null;
  zones: string[];
  pickup_days: number[];
  note: string | null;
  materials: { code: string; name_en: string; name_hi: string }[];
  rates: Record<string, number>;
  rates_updated_at: string | null;
  phone: string | null;
}

export const fromPublicJson = (j: PublicStorefrontJson, lang: 'hi' | 'en'): PublicStorefront => ({
  slug: j.slug,
  displayName: j.display_name,
  area: j.area,
  zones: j.zones ?? [],
  pickupDays: j.pickup_days ?? [],
  note: j.note,
  materials: (j.materials ?? []).map((m) => ({ code: m.code, name: lang === 'hi' ? m.name_hi : m.name_en })),
  rates: j.rates ?? {},
  ratesUpdatedAt: j.rates_updated_at,
  phone: j.phone,
});
