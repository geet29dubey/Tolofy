import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import type { SqlDriver, SqlValue } from './driver';

export async function openExpoDriver(name = 'tolofy.db'): Promise<SqlDriver> {
  const db = await SQLite.openDatabaseAsync(name);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlValue[] = []) => {
      await db.runAsync(sql, params);
    },
    all: <T,>(sql: string, params: SqlValue[] = []) => db.getAllAsync<T>(sql, params),
    get: <T,>(sql: string, params: SqlValue[] = []) => db.getFirstAsync<T>(sql, params),
    // Exclusive transactions keep other queries out mid-write on Android/iOS; web only offers the plain form.
    transaction: (fn) =>
      Platform.OS === 'web' ? db.withTransactionAsync(async () => fn()) : db.withExclusiveTransactionAsync(async () => fn()),
    close: () => db.closeAsync(),
  };
}
