import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '@/api/supabase';
import { useSessionStore } from '@/stores/session';
import { supabaseMarketApi, type MarketApi } from './api';
import { devMarketApi } from './devApi';

const BUYING_ROLES = new Set(['aggregator', 'trader', 'wholesale_buyer', 'recycler']);

let devApi: MarketApi | null = null;

export function useMarketApi(): MarketApi {
  const profile = useSessionStore((s) => s.profile);
  const roles = useSessionStore((s) => s.roles);
  return useMemo(() => {
    const sb = getSupabase();
    if (sb) return supabaseMarketApi(sb);
    devApi ??= devMarketApi({
      pincode: profile?.pincode ?? '110001',
      gradeCodes: profile?.materialIds ?? [],
      canBuy: roles.some((r) => BUYING_ROLES.has(r)),
    });
    return devApi;
  }, [profile, roles]);
}

export function useCanBuy(): boolean {
  return useSessionStore((s) => s.roles.some((r) => BUYING_ROLES.has(r)));
}

const KEYS = {
  requirements: ['market', 'requirements'],
  mine: ['market', 'mine'],
  offers: ['market', 'offers'],
  listings: ['market', 'listings'],
  invitations: ['market', 'invitations'],
} as const;

export const useMarketRequirements = () => {
  const api = useMarketApi();
  return useQuery({ queryKey: KEYS.requirements, queryFn: () => api.requirements() });
};
export const useMyRequirements = (enabled = true) => {
  const api = useMarketApi();
  return useQuery({ queryKey: KEYS.mine, queryFn: () => api.myRequirements(), enabled });
};
export const useMyOffers = () => {
  const api = useMarketApi();
  return useQuery({ queryKey: KEYS.offers, queryFn: () => api.myOffers() });
};
export const useListings = (enabled = true) => {
  const api = useMarketApi();
  return useQuery({ queryKey: KEYS.listings, queryFn: () => api.listings(), enabled });
};
export const useInvitations = () => {
  const api = useMarketApi();
  return useQuery({ queryKey: KEYS.invitations, queryFn: () => api.invitations() });
};
export const useAcceptedOffers = (requirementId?: string, enabled = true) => {
  const api = useMarketApi();
  return useQuery({ queryKey: ['market', 'accepted', requirementId ?? 'all'], queryFn: () => api.acceptedOffers(requirementId), enabled });
};
export const useMatchedOffers = (requirementId: string, includeSmall: boolean) => {
  const api = useMarketApi();
  return useQuery({ queryKey: ['market', 'match', requirementId, includeSmall], queryFn: () => api.matchOffers(requirementId, includeSmall) });
};

/** Every market write refreshes all market views. */
export function useMarketMutation<V, R>(fn: (api: MarketApi, v: V) => Promise<R>) {
  const api = useMarketApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: V) => fn(api, v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['market'] }),
  });
}
