import { config } from './config';

/** Public receipt page served by the web build at /r/<token>. */
export const receiptUrl = (token: string): string => `${config.webBaseUrl.replace(/\/$/, '')}/r/${token}`;

/** Public storefront page served by the web build at /s/<slug>. */
export const storefrontUrl = (slug: string): string => `${config.webBaseUrl.replace(/\/$/, '')}/s/${slug}`;

/** wa.me deep link; the user sends the message themselves from their own WhatsApp. */
export function whatsappUrl(text: string, phoneE164?: string | null): string {
  const to = phoneE164 ? phoneE164.replace(/\D/g, '') : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

/** Opens the phone dialler. */
export const telUrl = (phone: string): string => `tel:+91${phone.replace(/\D/g, '').slice(-10)}`;

export const weighmentUrl = (token: string): string => `${config.webBaseUrl.replace(/\/$/, '')}/w/${token}`;
export const reputationUrl = (token: string): string => `${config.webBaseUrl.replace(/\/$/, '')}/rep/${token}`;

/** A collector's invite for households, served at /join/c/<token>. */
export const collectorInviteUrl = (token: string): string => `${config.webBaseUrl.replace(/\/$/, '')}/join/c/${token}`;
