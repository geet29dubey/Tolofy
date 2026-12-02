import type { SqlDriver, SqlValue } from '../driver';

interface Stmt {
  run(...p: SqlValue[]): unknown;
  all(...p: SqlValue[]): unknown[];
  get(...p: SqlValue[]): unknown;
}
interface NodeDb {
  exec(sql: string): void;
  prepare(sql: string): Stmt;
}

/** node:sqlite adapter so repository SQL is tested for real, not mocked. */
export function nodeDriver(): SqlDriver {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (path: string) => NodeDb };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  const norm = (row: unknown) => (row ? { ...(row as object) } : null);
  return {
    exec: async (sql) => db.exec(sql),
    run: async (sql, p = []) => {
      db.prepare(sql).run(...p);
    },
    all: async <T,>(sql: string, p: SqlValue[] = []) => db.prepare(sql).all(...p).map((r) => norm(r) as T),
    get: async <T,>(sql: string, p: SqlValue[] = []) => norm(db.prepare(sql).get(...p)) as T | null,
    transaction: async (fn) => {
      db.exec('BEGIN');
      try {
        await fn();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
