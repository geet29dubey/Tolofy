/**
 * Public runtime configuration. Only EXPO_PUBLIC_* values are bundled into the
 * app; they must never contain secrets (the Supabase anon key is public by design,
 * all protection comes from Row Level Security).
 */
export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  /** Where the web build (public receipt links, storefronts) is hosted. */
  webBaseUrl: process.env.EXPO_PUBLIC_WEB_BASE_URL ?? 'https://tolofy.app',
  /** Tolofy Home (households) — Chapter II, off at launch. */
  FEATURE_HOME: process.env.EXPO_PUBLIC_FEATURE_HOME === 'true',
  /** Lets the app run without a backend in development, using OTP 123456. */
  devAuth: process.env.EXPO_PUBLIC_DEV_AUTH === 'true',
} as const;

export const hasSupabase = (): boolean => Boolean(config.supabaseUrl && config.supabaseAnonKey);
