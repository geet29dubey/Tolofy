import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getLocalDb } from '@/db';
import { useSyncNow } from '@/features/ledger/hooks';
import type { Storefront } from '@/features/ledger/types';

const KEY = ['storefront'] as const;

export function useStorefront() {
  return useQuery({
    queryKey: KEY,
    networkMode: 'always',
    queryFn: async () => (await getLocalDb()).repo.getStorefront(),
  });
}

export function useSaveStorefront() {
  const qc = useQueryClient();
  const syncNow = useSyncNow();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (sf: Omit<Storefront, 'syncState' | 'updatedAt'>) => (await getLocalDb()).repo.saveStorefront(sf),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: KEY });
      void syncNow().catch(() => undefined);
    },
  });
}
