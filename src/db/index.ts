import { getSupabase } from '@/api/supabase';
import { openExpoDriver } from './expoDriver';
import { LedgerRepo } from './repo';
import { migrate } from './schema';
import { SyncEngine } from './sync';
import { supabaseTransport } from './supabaseTransport';

export interface LocalDb {
  repo: LedgerRepo;
  sync: SyncEngine;
}

let opening: Promise<LocalDb> | null = null;

/** Opens the on-device database once. Screens that never touch it (the public receipt page) never open it. */
export function getLocalDb(): Promise<LocalDb> {
  if (!opening) {
    opening = (async () => {
      const driver = await openExpoDriver();
      await migrate(driver);
      const repo = new LedgerRepo(driver);
      const sb = getSupabase();
      return { repo, sync: new SyncEngine(repo, sb ? supabaseTransport(sb) : null) };
    })();
    opening.catch(() => (opening = null));
  }
  return opening;
}
