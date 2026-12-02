import * as WebBrowser from 'expo-web-browser';
import { getSupabase } from '@/api/supabase';
import { config } from '@/lib/config';

/**
 * SaaS billing only (Tolofy Trader plans). Trade money never passes through Tolofy.
 * The billing service creates a Razorpay payment link / subscription and the plan is
 * activated only by its verified webhook, never by the app.
 */
export interface BillingProvider {
  readonly isSample: boolean;
  checkout(planCode: string): Promise<'opened' | 'activated'>;
}

export class BillingError extends Error {
  constructor(public readonly reason: 'not_configured' | 'pilot_used' | 'not_owner' | 'failed', message?: string) {
    super(message ?? reason);
  }
}

export function razorpayBilling(): BillingProvider {
  return {
    isSample: false,
    async checkout(planCode) {
      const sb = getSupabase();
      if (!sb || !config.apiBaseUrl) throw new BillingError('not_configured');
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new BillingError('failed', 'not signed in');
      const res = await fetch(`${config.apiBaseUrl.replace(/\/$/, '')}/v1/billing/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ plan_code: planCode }),
      });
      const body = (await res.json().catch(() => ({}))) as { short_url?: string; detail?: string };
      if (res.status === 409) throw new BillingError('pilot_used', body.detail);
      if (res.status === 403) throw new BillingError('not_owner', body.detail);
      if (!res.ok || !body.short_url) throw new BillingError('failed', body.detail);
      await WebBrowser.openBrowserAsync(body.short_url);
      return 'opened';
    },
  };
}
