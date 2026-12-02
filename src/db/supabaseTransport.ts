import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReceiptStatus } from '@/features/ledger/types';
import type { OutboxOp } from './repo';
import { PermanentSyncError, type SyncTransport } from './sync';

/** Postgres error classes that will never succeed on retry (bad data, not bad network). */
const PERMANENT = /^(22|23|42|P0)/;

export function supabaseTransport(sb: SupabaseClient): SyncTransport {
  return {
    async push(op: OutboxOp, payload: unknown, idempotencyKey: string) {
      const { error } = await sb.rpc(op, { p_idempotency_key: idempotencyKey, p_payload: payload });
      if (!error) return;
      if (error.code && PERMANENT.test(error.code)) throw new PermanentSyncError(error.message);
      throw new Error(error.message);
    },
    async receiptStatuses(tokens: string[]) {
      const { data, error } = await sb.rpc('my_receipt_statuses', { p_tokens: tokens });
      if (error) throw new Error(error.message);
      const out: Record<string, ReceiptStatus> = {};
      for (const row of (data ?? []) as { token: string; status: ReceiptStatus }[]) out[row.token] = row.status;
      return out;
    },
  };
}
