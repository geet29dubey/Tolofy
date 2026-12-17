import { useCallback, useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ensureServerOrg } from '@/api/onboarding';
import { getLocalDb } from '@/db';
import { downloadLedger } from '@/db/download';
import i18n from '@/i18n';
import { notify } from '@/lib/dialog';
import { useSessionStore } from '@/stores/session';
import type { NewEntryInput } from '@/db/repo';
import { computeDues, summariseDues } from '@/features/dues/compute';
import { stockByGrade } from '@/features/stock/compute';
import { currentEntries } from './compute';
import { todaySummary } from './today';
import type { Customer, LedgerEntry, Payment } from './types';

export const LEDGER_KEY = ['ledger'] as const;

/** The signed-in user whose records were already downloaded in this app session. */
let downloadedFor: string | null = null;
let downloadWarnedFor: string | null = null;
// Signing out clears this device, so the next sign-in (even the same number) downloads again.
useSessionStore.subscribe((st) => {
  if (!st.userId) downloadedFor = downloadWarnedFor = null;
});

/** Settings: download again on demand (adds only what this device is missing). */
export function useDownloadLedger() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { repo } = await getLocalDb();
      await ensureServerOrg();
      return downloadLedger(repo);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: LEDGER_KEY });
      await qc.invalidateQueries({ queryKey: ['storefront'] });
    },
  });
}

interface LedgerSnapshot {
  all: LedgerEntry[]; // every version
  payments: Payment[];
  customers: Customer[];
  outbox: { queued: number; failed: number };
  syncEnabled: boolean;
}

async function loadSnapshot(): Promise<LedgerSnapshot> {
  const { repo, sync } = await getLocalDb();
  const [all, payments, customers, outbox] = await Promise.all([
    repo.listEntries({ includeHistory: true }),
    repo.listPayments(),
    repo.listCustomers(),
    repo.outboxCounts(),
  ]);
  return { all, payments, customers, outbox, syncEnabled: sync.enabled };
}

/** One local read feeds every collector screen; derived views are memoised. */
export function useLedger() {
  const q = useQuery({ queryKey: LEDGER_KEY, queryFn: loadSnapshot, networkMode: 'always', staleTime: Infinity });
  const derived = useMemo(() => {
    const all = q.data?.all ?? [];
    const payments = q.data?.payments ?? [];
    const entries = currentEntries(all);
    const dues = computeDues(all, payments);
    return {
      entries,
      all,
      payments,
      customers: q.data?.customers ?? [],
      outbox: q.data?.outbox ?? { queued: 0, failed: 0 },
      syncEnabled: q.data?.syncEnabled ?? false,
      stock: stockByGrade(all),
      dues,
      duesSummary: summariseDues(dues),
      today: todaySummary(all),
    };
  }, [q.data]);
  return { ...q, ...derived };
}

export function useSyncNow() {
  const qc = useQueryClient();
  return useCallback(async () => {
    const { sync, repo } = await getLocalDb();
    if (sync.enabled) {
      // Records can only reach the server once the business exists there.
      const org = await ensureServerOrg().catch((e: unknown) => {
        if (__DEV__) console.warn('[sync] could not set up the business on the server', e);
        return 'skipped' as const;
      });
      // Items that failed earlier because the business was missing can now go through.
      if (org === 'created') await repo.retryFailed();
      // Once per sign-in, bring back what this business already has on the server (signing out clears this device).
      const userId = useSessionStore.getState().userId;
      if (org === 'ok' && userId && downloadedFor !== userId) {
        try {
          await downloadLedger(repo);
          downloadedFor = userId;
        } catch (e) {
          // Say why once per session, so missing records never go unexplained; it is tried again next time.
          if (downloadWarnedFor !== userId) {
            downloadWarnedFor = userId;
            notify(i18n.t('settings.downloadFailed', { reason: e instanceof Error ? e.message : String(e) }));
          }
        }
      }
    }
    const r = await sync.sync();
    // Refresh even when nothing was pushed: receipt confirmations may have been pulled.
    if (sync.enabled) {
      await qc.invalidateQueries({ queryKey: LEDGER_KEY });
      await qc.invalidateQueries({ queryKey: ['storefront'] });
    }
    return r;
  }, [qc]);
}

/** Syncs when the network comes back and when the app returns to the foreground. */
export function useBackgroundSync() {
  const syncNow = useSyncNow();
  useEffect(() => {
    let wasOnline = true;
    const offNet = NetInfo.addEventListener((s) => {
      const online = s.isConnected !== false && s.isInternetReachable !== false;
      if (online && !wasOnline) void syncNow().catch(() => undefined);
      wasOnline = online;
    });
    const offApp = AppState.addEventListener('change', (st) => {
      if (st === 'active') void syncNow().catch(() => undefined);
    });
    void syncNow().catch(() => undefined);
    return () => {
      offNet();
      offApp.remove();
    };
  }, [syncNow]);
}

function useLedgerMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  const syncNow = useSyncNow();
  return useMutation({
    mutationFn: fn,
    networkMode: 'always', // local writes never wait for the network
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: LEDGER_KEY });
      void syncNow().catch(() => undefined);
    },
  });
}

export const useAddEntry = () =>
  useLedgerMutation(async (v: { input: NewEntryInput; supersedes?: LedgerEntry }) => {
    const { repo } = await getLocalDb();
    return repo.addEntry(v.input, v.supersedes ? { supersedes: v.supersedes } : undefined);
  });

export const useAddPayment = () =>
  useLedgerMutation(async (v: { entryId: string; amountPaise: number; mode: Payment['mode']; ref: string | null }) => {
    const { repo } = await getLocalDb();
    return repo.addPayment(v);
  });

export const useUpsertCustomer = () =>
  useLedgerMutation(async (v: { id?: string; name: string; phone: string | null; kind: Customer['kind']; notes?: string | null }) => {
    const { repo } = await getLocalDb();
    return repo.upsertCustomer(v);
  });

export const useRemoveCustomer = () =>
  useLedgerMutation(async (id: string) => {
    const { repo } = await getLocalDb();
    await repo.removeCustomer(id);
  });

export const useRetryFailed = () =>
  useLedgerMutation(async () => {
    const { repo } = await getLocalDb();
    await repo.retryFailed();
  });
