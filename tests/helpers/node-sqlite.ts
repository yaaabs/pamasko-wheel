import { DatabaseSync } from 'node:sqlite';

import type { SessionDatabase, SqlValue } from '../../src/storage/database';

/** Real SQLite transport for repository tests; production uses Expo's native handle. */
export class NodeSessionDatabase implements SessionDatabase {
  readonly native: DatabaseSync;
  commitFailure: 'before' | 'after' | null = null;
  closed = false;

  constructor(path: string) {
    this.native = new DatabaseSync(path);
  }

  async execAsync(sql: string): Promise<void> {
    const failure = sql === 'COMMIT' ? this.commitFailure : null;
    if (failure) this.commitFailure = null;
    if (failure === 'before') throw new Error('forced failure before commit');
    this.native.exec(sql);
    if (failure === 'after') throw new Error('lost commit response');
  }

  async runAsync(sql: string, params: SqlValue[]): Promise<{ changes: number }> {
    return { changes: Number(this.native.prepare(sql).run(...params).changes) };
  }

  async getFirstAsync<T>(sql: string, params: SqlValue[]): Promise<T | null> {
    return (this.native.prepare(sql).get(...params) as T | undefined) ?? null;
  }

  async getAllAsync<T>(sql: string, params: SqlValue[]): Promise<T[]> {
    return this.native.prepare(sql).all(...params) as T[];
  }

  async closeAsync(): Promise<void> {
    if (!this.closed) this.native.close();
    this.closed = true;
  }
}
