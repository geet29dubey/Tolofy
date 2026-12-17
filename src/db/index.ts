import { getSupabase } from '@/api/supabase';
import type { SqlDriver } from './driver';
import { openExpoDriver } from './expoDriver';
import { LedgerRepo } from './repo';
import { migrate } from './schema';
import { SyncEngine } from './sync';
import { supabaseTransport } from './supabaseTransport';
import { claimTab, onTabLockLost, TabBusyError } from './tabLock';

export interface LocalDb {
  repo: LedgerRepo;
  sync: SyncEngine;
}

let opening: Promise<LocalDb> | null = null;
let driverClose: (() => Promise<void>) | undefined;

// Another tab took over the database: close it here so that tab can open it.
onTabLockLost(() => {
  opening = null;
  void driverClose?.().catch(() => undefined);
  driverClose = undefined;
});

/** The other tab may need a moment to let go of the files after a take-over. */
async function openWithRetry(): Promise<SqlDriver> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await openExpoDriver();
    } catch (e) {
      if (attempt >= 8) throw e;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
}

/** Opens the on-device database once. Screens that never touch it (the public receipt page) never open it. */
export function getLocalDb(): Promise<LocalDb> {
  if (!opening) {
    opening = (async () => {
      if (!(await claimTab())) throw new TabBusyError();
      const driver = await openWithRetry();
      driverClose = driver.close;
      await migrate(driver);
      const repo = new LedgerRepo(driver);
      const sb = getSupabase();
      return { repo, sync: new SyncEngine(repo, sb ? supabaseTransport(sb) : null) };
    })();
    opening.catch(() => (opening = null));
  }
  return opening;
}
