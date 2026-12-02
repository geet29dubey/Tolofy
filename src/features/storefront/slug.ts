/** URL-safe slug from a business name plus a short random suffix: "Gupta Kabadi" → "gupta-kabadi-x7k2". */
export function makeSlug(name: string, random: () => number = Math.random): string {
  const base = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(random() * 31)]).join('');
  return `${base.length >= 3 ? base : 'tolofy'}-${suffix}`;
}

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{3,59}$/;
