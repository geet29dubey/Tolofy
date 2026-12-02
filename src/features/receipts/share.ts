import type { ComponentRef, RefObject } from 'react';
import { Linking, Platform, Share, type View } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import type { TFunction } from 'i18next';
import { gradeLabel } from '@/features/catalogue/labels';
import { tDynamic } from '@/i18n/dynamic';
import { formatDateTime, formatINR, formatKg, formatRate } from '@/lib/format';
import { whatsappUrl } from '@/lib/links';
import { colors } from '@/theme/colors';
import type { ReceiptData } from './model';

/** Captures the on-screen receipt as a PNG (kept small: JPEG-like quality on low-end phones). */
export type ReceiptViewRef = RefObject<ComponentRef<typeof View> | null>;

export async function shareReceiptImage(ref: ReceiptViewRef): Promise<void> {
  // view-shot's CaptureTarget predates React Native's element types; the host element is what it needs.
  const uri = await captureRef(ref as unknown as Parameters<typeof captureRef>[0], { format: 'png', quality: 0.9, result: 'tmpfile' });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Tolofy' });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

export function receiptHtml(r: ReceiptData, t: TFunction, lang: 'hi' | 'en'): string {
  const material = r.gradeName ?? gradeLabel(t, r.gradeCode);
  const rows: [string, string][] = [
    [t('receipt.weight'), formatKg(r.weightTenths / 10)],
    ...r.deductions.filter((d) => d.kind === 'weight').map((d): [string, string] => [tDynamic(t, `ledger.reasons.${d.reason}`), `− ${formatKg(d.value / 10)}`]),
    [t('receipt.rate'), formatRate(r.ratePaise / 100)],
    [t('receipt.amount'), formatINR(r.grossPaise / 100)],
    ...r.deductions.filter((d) => d.kind === 'amount').map((d): [string, string] => [tDynamic(t, `ledger.reasons.${d.reason}`), `− ${formatINR(d.value / 100)}`]),
  ];
  const net = r.direction === 'buy' ? t('receipt.netToYou') : t('receipt.netAmount');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:sans-serif;color:${colors.koyla};background:${colors.cream};padding:24px}
    .card{border:2px solid ${colors.ret};border-radius:16px;padding:20px;max-width:420px}
    h1{color:${colors.hara};margin:0 0 4px} h2{margin:0 0 12px;font-size:18px}
    td{padding:4px 0;font-size:16px} td.v{text-align:right;font-weight:bold}
    .net td{font-size:22px;border-top:2px solid ${colors.ret};padding-top:10px} .net td.v{color:${colors.taambaDeep}}
    .muted{color:${colors.graphite};font-size:14px}
  </style></head><body><div class="card">
    <h1>tolofy</h1><h2>${esc(t('receipt.title'))}</h2>
    <div class="muted">${esc(r.businessName)} · ${esc(r.counterpartyName)}</div>
    <div class="muted">${esc(material)}${r.sample ? ' · ' + esc(t('common.sample')) : ''}</div>
    <table width="100%">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="v">${esc(v)}</td></tr>`).join('')}
    <tr class="net"><td>${esc(net)}</td><td class="v">${esc(formatINR(r.netPaise / 100))}</td></tr></table>
    ${r.paymentRef ? `<div class="muted">${esc(t('receipt.ref'))}: ${esc(r.paymentRef)}</div>` : ''}
    <div class="muted">${esc(formatDateTime(r.occurredAt, lang))}</div>
    <p class="muted">${esc(t(r.status === 'confirmed' ? 'receipt.confirmedExplain' : r.status === 'disputed' ? 'receipt.disputedExplain' : 'receipt.privateExplain'))}</p>
    <p class="muted">${esc(t('receipt.poweredBy'))}</p>
  </div></body></html>`;
}

export async function shareReceiptPdf(r: ReceiptData, t: TFunction, lang: 'hi' | 'en'): Promise<void> {
  const html = receiptHtml(r, t, lang);
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}

/** Opens WhatsApp with the receipt summary and confirm link, falling back to the system share sheet. */
export async function shareReceiptLink(text: string, phone: string | null): Promise<void> {
  const url = whatsappUrl(text, phone);
  try {
    await Linking.openURL(url);
  } catch {
    await Share.share({ message: text });
  }
}
