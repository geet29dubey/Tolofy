/** Minimal SQL driver so the same repository runs on expo-sqlite (app) and node:sqlite (tests). */
export type SqlValue = string | number | null;

export interface SqlDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  get<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  /** Runs fn atomically. Nested calls are not supported. */
  transaction(fn: () => Promise<void>): Promise<void>;
  /** Releases the database (web: lets another tab open it). */
  close?(): Promise<void>;
}
