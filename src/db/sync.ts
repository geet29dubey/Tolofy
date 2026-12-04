import type { LedgerRepo, OutboxItem, OutboxOp } from './repo';
import type { ReceiptStatus } from '@/features/ledger/types';

export class PermanentSyncError extends Error {}

/** Where queued writes go. Supabase RPCs today; could be the FastAPI service. */
export interface SyncTransport {
  push(op: OutboxOp, payload: unknown, idempotencyKey: string): Promise<void>;
  /** Receipt confirmations made by counterparties through the public link. */
  receiptStatuses(tokens: string[]): Promise<Record<string, ReceiptStatus>>;
}

export interface SyncResult {
  pushed: number;
  retried: number;
  failed: number;
}

/**
 * Drains the outbox in order. Items for the same record are sent in sequence;
 * the server de-duplicates by idempotency key, so a replay after a crash is safe.
 */
export class SyncEngine {
  private running: Promise<SyncResult> | null = null;

  constructor(
    private readonly repo: LedgerRepo,
    private readonly transport: SyncTransport | null,
  ) {}

  get enabled(): boolean {
    return this.transport !== null;
  }

  sync(): Promise<SyncResult> {
    // Coalesce concurrent triggers (reconnect + focus + new entry) into one run.
    if (!this.running) this.running = this.run().finally(() => (this.running = null));
    return this.running;
  }

  private async run(): Promise<SyncResult> {
    const result: SyncResult = { pushed: 0, retried: 0, failed: 0 };
    if (!this.transport) return result;
    const blocked = new Set<string>();
    for (;;) {
      const batch = (await this.repo.pendingOutbox()).filter((i) => !blocked.has(i.recordId));
      if (batch.length === 0) break;
      for (const item of batch) {
        if (blocked.has(item.recordId)) continue;
        const ok = await this.pushOne(item, result);
        if (!ok) blocked.add(item.recordId); // keep later ops for this record in order
      }
      if (result.retried > 0) break; // network trouble: stop and wait for the next trigger
    }
    await this.pullReceiptStatuses();
    return result;
  }

  private async pushOne(item: OutboxItem, result: SyncResult): Promise<boolean> {
    try {
      await this.transport!.push(item.op, JSON.parse(item.payload), item.idempotencyKey);
      await this.repo.markDone(item);
      result.pushed++;
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (__DEV__) console.warn(`[sync] ${item.op} ${e instanceof PermanentSyncError ? 'failed' : 'will retry'}: ${msg}`);
      if (e instanceof PermanentSyncError) {
        await this.repo.markFailed(item, msg);
        result.failed++;
      } else {
        await this.repo.markRetry(item, msg);
        result.retried++;
      }
      return false;
    }
  }

  private async pullReceiptStatuses() {
    try {
      const tokens = await this.repo.receiptTokens();
      if (tokens.length === 0) return;
      const statuses = await this.transport!.receiptStatuses(tokens);
      for (const [token, status] of Object.entries(statuses)) await this.repo.setReceiptStatus(token, status);
    } catch {
      // Statuses refresh on the next run.
    }
  }
}
