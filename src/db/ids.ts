/** RFC 4122 v4 UUID. Uses expo-crypto in the app; tests may inject their own. */
let generator: () => string = () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { randomUUID } = require('expo-crypto') as { randomUUID: () => string };
  return randomUUID();
};

export const newId = (): string => generator();
export function setIdGenerator(fn: () => string): void {
  generator = fn;
}

/** 128-bit random token for public receipt links (URL-safe hex). */
export const newToken = (): string => newId().replace(/-/g, '');
