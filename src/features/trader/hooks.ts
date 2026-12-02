import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '@/api/supabase';
import { getLocalDb } from '@/db';
import { razorpayBilling, type BillingProvider } from '@/features/billing/provider';
import { currentEntries, entryTotals } from '@/features/ledger/compute';
import { stockByGrade } from '@/features/stock/compute';
import { useSessionStore } from '@/stores/session';
import { supabaseTraderApi, type TraderApi } from './api';
import { devTraderApi } from './devApi';

let dev: (TraderApi & { devActivate: (code: string) => Promise<void> }) | null = null;

function devApi() {
  dev ??= devTraderApi({
    entitlements: () => useSessionStore.getState().entitlements,
    setEntitlements: (m) => useSessionStore.getState().setEntitlements(m),
    ownerPhone: useSessionStore.getState().phone ?? '',
    ownStock: async () => {
      const { repo } = await getLocalDb();
      const all = await repo.listEntries({ includeHistory: true });
      const buys = currentEntries(all).filter((e) => e.direction === 'buy');
      return stockByGrade(all).map((s) => {
        const g = buys.filter((e) => e.gradeCode === s.gradeCode);
        const kg = g.reduce((a, e) => a + entryTotals(e).netWeightTenths / 10, 0);
        const paise = g.reduce((a, e) => a + entryTotals(e).netPaise, 0);
        return { gradeCode: s.gradeCode, kg: s.onHandTenths / 10, avgCostPaise: kg > 0 ? Math.round(paise / kg) : 0 };
      });
    },
  }) as TraderApi & { devActivate: (code: string) => Promise<void> };
  return dev;
}

export function useTraderApi(): TraderApi {
  return useMemo(() => {
    const sb = getSupabase();
    return sb ? supabaseTraderApi(sb) : devApi();
  }, []);
}

export function useBilling(): BillingProvider {
  return useMemo(() => {
    if (getSupabase()) return razorpayBilling();
    const d = devApi();
    return { isSample: true, checkout: async (code: string) => { await d.devActivate(code); return 'activated' as const; } };
  }, []);
}

export const usePools = (enabled = true) => {
  const api = useTraderApi();
  return useQuery({ queryKey: ['trader', 'pools'], queryFn: () => api.myPools(), enabled });
};
export const useLoad = (poolId: string) => {
  const api = useTraderApi();
  return useQuery({ queryKey: ['trader', 'load', poolId], queryFn: () => api.loadDetail(poolId) });
};
export const useCandidates = (poolId: string, enabled: boolean) => {
  const api = useTraderApi();
  return useQuery({ queryKey: ['trader', 'candidates', poolId], queryFn: () => api.candidates(poolId), enabled });
};
export const useTeam = () => {
  const api = useTraderApi();
  return useQuery({ queryKey: ['trader', 'team'], queryFn: () => api.team() });
};
export const useSubscription = (enabled = true) => {
  const api = useTraderApi();
  const setEntitlements = useSessionStore((s) => s.setEntitlements);
  return useQuery({
    queryKey: ['trader', 'subscription'],
    queryFn: async () => {
      const v = await api.subscription();
      setEntitlements(v.entitlements); // keep tab visibility in step with the server
      return v;
    },
    enabled,
  });
};

export function useTraderMutation<V, R>(fn: (api: TraderApi, v: V) => Promise<R>) {
  const api = useTraderApi();
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: V) => fn(api, v), onSuccess: () => qc.invalidateQueries({ queryKey: ['trader'] }) });
}
