import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '@/api/supabase';
import { config } from '@/lib/config';
import { supabaseHomeApi, type HomeApi } from './api';
import { devHomeApi } from './devApi';

export const homeEnabled = (): boolean => config.FEATURE_HOME;

export function useHomeApi(): HomeApi {
  return useMemo(() => {
    const sb = getSupabase();
    return sb ? supabaseHomeApi(sb) : devHomeApi;
  }, []);
}

export const useHouseholdMe = () => {
  const api = useHomeApi();
  return useQuery({ queryKey: ['home', 'me'], queryFn: () => api.me(), enabled: homeEnabled() });
};
export const useHouseholdRates = () => {
  const api = useHomeApi();
  return useQuery({ queryKey: ['home', 'rates'], queryFn: () => api.rateList(), enabled: homeEnabled() });
};
export const useMyPickups = () => {
  const api = useHomeApi();
  return useQuery({ queryKey: ['home', 'pickups'], queryFn: () => api.myPickups(), enabled: homeEnabled(), refetchInterval: 30_000 });
};
export const useCollectorHome = () => {
  const api = useHomeApi();
  return useQuery({ queryKey: ['home', 'collector'], queryFn: () => api.collectorMe(), enabled: homeEnabled() });
};
export const useOpenPickups = (enabled: boolean) => {
  const api = useHomeApi();
  return useQuery({ queryKey: ['home', 'open'], queryFn: () => api.openPickups(), enabled: homeEnabled() && enabled, refetchInterval: 30_000 });
};
export const useAssignedPickups = () => {
  const api = useHomeApi();
  return useQuery({ queryKey: ['home', 'assigned'], queryFn: () => api.assignedPickups(), enabled: homeEnabled() });
};

export function useHomeMutation<V, R>(fn: (api: HomeApi, v: V) => Promise<R>) {
  const api = useHomeApi();
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: V) => fn(api, v), onSuccess: () => qc.invalidateQueries({ queryKey: ['home'] }) });
}
