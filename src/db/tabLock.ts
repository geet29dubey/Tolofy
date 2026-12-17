import { Platform } from 'react-native';
import { create } from 'zustand';

/**
 * On the web, the on-device database (SQLite in the browser's private file storage) can be open in only one
 * tab at a time; a second tab would silently see no records. A Web Lock decides which tab owns it. Any other
 * tab shows a notice and can take over ("Use Tolofy here"), which makes the first tab let go.
 */
export const useDbTabStore = create<{ busy: boolean }>(() => ({ busy: false }));

const LOCK = 'tolofy-local-db';
const TAKE_OVER = 'tolofy.useHere';
let onLost: (() => void) | null = null;
let held = false; // this tab owns the lock

export function onTabLockLost(fn: () => void) {
  onLost = fn;
}

interface WebLocks {
  request(name: string, opts: { ifAvailable?: boolean; steal?: boolean }, cb: (lock: unknown) => unknown): Promise<unknown>;
}
const locks = (): WebLocks | null =>
  Platform.OS === 'web' && typeof navigator !== 'undefined' ? ((navigator as unknown as { locks?: WebLocks }).locks ?? null) : null;

/** Resolves true when this tab may open the database (always true off the web or without Web Locks). */
export function claimTab(): Promise<boolean> {
  const l = locks();
  if (!l || held) return Promise.resolve(true);
  let takeOver = false;
  try {
    takeOver = sessionStorage.getItem(TAKE_OVER) === '1';
    sessionStorage.removeItem(TAKE_OVER);
  } catch {
    // storage blocked: just ask politely
  }
  return new Promise((resolve) => {
    l.request(LOCK, takeOver ? { steal: true } : { ifAvailable: true }, (lock) => {
      if (!lock) {
        useDbTabStore.setState({ busy: true });
        resolve(false);
        return undefined;
      }
      held = true;
      useDbTabStore.setState({ busy: false });
      resolve(true);
      return new Promise<void>(() => undefined); // held until this tab closes or another one takes over
    }).catch(() => {
      // Another tab took over: let go of the database so it can open it.
      held = false;
      useDbTabStore.setState({ busy: true });
      onLost?.();
      // The browser only frees the database files when this page's worker ends: reload. After the reload this
      // tab cannot get the lock, so it shows the "open in another tab" notice.
      window.location.reload();
    });
  });
}

/** "Use Tolofy here": reload this tab and take the database from the other one. */
export function takeOverTab() {
  try {
    sessionStorage.setItem(TAKE_OVER, '1');
  } catch {
    // without storage the reload still works once the other tab is closed
  }
  window.location.reload();
}

export class TabBusyError extends Error {
  constructor() {
    super('Tolofy is open in another tab');
    this.name = 'TabBusyError';
  }
}
