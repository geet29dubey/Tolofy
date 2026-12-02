import { config } from './config';

/** Public receipt page served by the web build at /r/<token>. */
export const receiptUrl = (token: string): string => `${config.webBaseUrl.replace(/\/$/, '')}/r/${token}`;

/** wa.me deep link; the user sends the message themselves from their own WhatsApp. */
export function whatsappUrl(text: string, phoneE164?: string | null): string {
  const to = phoneE164 ? phoneE164.replace(/\D/g, '') : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
