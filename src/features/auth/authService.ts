import { randomUUID } from 'expo-crypto';
import { getSupabase } from '@/api/supabase';
import { config } from '@/lib/config';

export class AuthError extends Error {
  constructor(public readonly code: 'invalid_otp' | 'network' | 'not_configured' | 'rate_limited', message?: string) {
    super(message ?? code);
  }
}

/** Provider-neutral phone OTP auth so the backend can change without touching screens. */
export interface AuthService {
  readonly isDev: boolean;
  sendOtp(phoneE164: string): Promise<void>;
  verifyOtp(phoneE164: string, code: string): Promise<{ userId: string }>;
  signOut(): Promise<void>;
}

/** Shows Supabase's real reason in the browser console during development (never the phone number). */
function logAuthError(step: string, error: { status?: number; message: string }) {
  if (__DEV__) console.warn(`[auth] ${step} failed (${error.status ?? 'no status'}): ${error.message}`);
}

class SupabaseAuthService implements AuthService {
  readonly isDev = false;
  private get sb() {
    const sb = getSupabase();
    if (!sb) throw new AuthError('not_configured');
    return sb;
  }
  async sendOtp(phone: string) {
    const { error } = await this.sb.auth.signInWithOtp({ phone });
    if (error) logAuthError('sendOtp', error);
    if (error) throw new AuthError(error.status === 429 ? 'rate_limited' : 'network', error.message);
  }
  async verifyOtp(phone: string, token: string) {
    const { data, error } = await this.sb.auth.verifyOtp({ phone, token, type: 'sms' });
    if (error) logAuthError('verifyOtp', error);
    if (error || !data.user) throw new AuthError(error?.status === 403 || error?.status === 400 ? 'invalid_otp' : 'network', error?.message);
    return { userId: data.user.id };
  }
  async signOut() {
    const { error } = await this.sb.auth.signOut();
    if (error) {
      logAuthError('signOut', error);
      // The server could not be reached or refused: still forget the session on this device.
      await this.sb.auth.signOut({ scope: 'local' });
    }
  }
}

/** Offline development stand-in. Never used when Supabase is configured. */
export const DEV_OTP = '123456';
class DevAuthService implements AuthService {
  readonly isDev = true;
  async sendOtp() {}
  async verifyOtp(_phone: string, code: string) {
    if (code !== DEV_OTP) throw new AuthError('invalid_otp');
    return { userId: randomUUID() };
  }
  async signOut() {}
}

let instance: AuthService | null = null;
export function getAuthService(): AuthService {
  if (instance) return instance;
  if (getSupabase()) instance = new SupabaseAuthService();
  else if (config.devAuth || __DEV__) instance = new DevAuthService();
  else throw new AuthError('not_configured', 'Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY');
  return instance;
}

/**
 * The message shown under the phone or code field. Supabase's own reason is added in brackets so a
 * misconfigured project (provider off, test number not saved, keys missing) can be told apart from a
 * real network failure. Supabase's messages never contain the phone number.
 */
export function authErrorText(t: (key: 'auth.invalidOtp' | 'auth.networkError') => string, e: unknown): string {
  const base = e instanceof AuthError && e.code === 'invalid_otp' ? t('auth.invalidOtp') : t('auth.networkError');
  const detail = e instanceof AuthError ? (e.message !== e.code ? e.message : '') : e instanceof Error ? e.message : '';
  return detail ? `${base} (${detail})` : base;
}
