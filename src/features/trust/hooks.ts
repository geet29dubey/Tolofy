import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '@/api/supabase';
import { supabaseTrustApi, type TrustApi } from './api';
import { devTrustApi } from './devApi';

export function useTrustApi(): TrustApi {
  return useMemo(() => {
    const sb = getSupabase();
    return sb ? supabaseTrustApi(sb) : devTrustApi;
  }, []);
}

export const useDisputes = () => {
  const api = useTrustApi();
  return useQuery({ queryKey: ['trust', 'disputes'], queryFn: () => api.myDisputes() });
};
export const useReputation = () => {
  const api = useTrustApi();
  return useQuery({ queryKey: ['trust', 'reputation'], queryFn: () => api.myReputation(180) });
};
export const useVerifications = (enabled = true) => {
  const api = useTrustApi();
  return useQuery({ queryKey: ['trust', 'verifications'], queryFn: () => api.myVerifications(), enabled });
};
export const useRates = (grade: string) => {
  const api = useTrustApi();
  return useQuery({ queryKey: ['trust', 'rates', grade], queryFn: () => api.rates(grade, 6), staleTime: 6 * 3_600_000 });
};

export function useTrustMutation<V, R>(fn: (api: TrustApi, v: V) => Promise<R>) {
  const api = useTrustApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: V) => fn(api, v),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['trust'] });
      await qc.invalidateQueries({ queryKey: ['trader'] });
      await qc.invalidateQueries({ queryKey: ['public-receipt'] });
      await qc.invalidateQueries({ queryKey: ['public-weighment'] });
      await qc.invalidateQueries({ queryKey: ['home'] });
    },
  });
}
