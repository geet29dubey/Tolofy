import { getSupabase } from '@/api/supabase';
import type { LedgerRepo, LedgerDownload } from './repo';

/** Fetches this business's synced records from the server and adds the ones this device lacks. */
export async function downloadLedger(repo: LedgerRepo): Promise<{ customers: number; entries: number; payments: number } | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc('my_ledger_download');
  if (error) throw Object.assign(new Error(error.code ? `${error.message} [${error.code}]` : error.message), { code: error.code });
  return repo.importDownload(data as LedgerDownload);
}
