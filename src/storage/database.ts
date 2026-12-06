export type SqlValue = string | number | null;

/** Shared subset implemented by Expo SQLite and the real Node SQLite test transport. */
export interface SessionDatabase {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SqlValue[]): Promise<{ changes: number }>;
  getFirstAsync<T>(sql: string, params: SqlValue[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params: SqlValue[]): Promise<T[]>;
  closeAsync(): Promise<void>;
}

export async function rollback(db: SessionDatabase): Promise<void> {
  try {
    await db.execAsync('ROLLBACK');
  } catch {
    // The transaction may already have ended; preserve the original operation error.
  }
}

export async function initializeSessionDatabase(db: SessionDatabase): Promise<void> {
  await db.execAsync('PRAGMA busy_timeout = 1000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
    if (!row || ![0, 1, 2].includes(row.user_version)) {
      throw new Error('Unsupported session schema version; the database was not reset.');
    }
    if (row.user_version === 0) {
      await db.execAsync(`
        CREATE TABLE sessions (
          id TEXT PRIMARY KEY NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('active', 'completed', 'abandoned')),
          created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms) = 'integer' AND created_at_ms BETWEEN 0 AND 9007199254740991),
          spins_per_turn INTEGER NOT NULL CHECK(typeof(spins_per_turn) = 'integer' AND spins_per_turn BETWEEN 1 AND 1000),
          turn_number INTEGER NOT NULL CHECK(typeof(turn_number) = 'integer' AND turn_number BETWEEN 1 AND 1000),
          draw_count INTEGER NOT NULL CHECK(typeof(draw_count) = 'integer' AND draw_count BETWEEN 0 AND 1000),
          initial_pool_json TEXT NOT NULL,
          remaining_pool_json TEXT NOT NULL
        );
        CREATE UNIQUE INDEX sessions_one_active ON sessions(status) WHERE status = 'active';
        CREATE INDEX sessions_history ON sessions(created_at_ms DESC, id DESC);
        CREATE TABLE session_draws (
          session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT,
          ordinal INTEGER NOT NULL CHECK(typeof(ordinal) = 'integer' AND ordinal BETWEEN 1 AND 1000),
          gift_index INTEGER NOT NULL CHECK(typeof(gift_index) = 'integer' AND gift_index BETWEEN 0 AND 49),
          amount_centavos INTEGER NOT NULL CHECK(typeof(amount_centavos) = 'integer' AND amount_centavos BETWEEN 1 AND 9007199254740991),
          pool_before_json TEXT NOT NULL,
          committed_at_ms INTEGER NOT NULL CHECK(typeof(committed_at_ms) = 'integer' AND committed_at_ms BETWEEN 0 AND 9007199254740991),
          revealed_at_ms INTEGER CHECK(revealed_at_ms IS NULL OR (typeof(revealed_at_ms) = 'integer' AND revealed_at_ms BETWEEN 0 AND 9007199254740991)),
          PRIMARY KEY(session_id, ordinal)
        );
        CREATE UNIQUE INDEX session_draws_one_pending ON session_draws(session_id) WHERE revealed_at_ms IS NULL;
        PRAGMA user_version = 1;
      `);
    }
    if (row.user_version < 2) {
      await db.execAsync(`
        CREATE TABLE random_wheel (
          id INTEGER PRIMARY KEY CHECK(id = 1),
          revision INTEGER NOT NULL CHECK(revision BETWEEN 0 AND 9007199254740991),
          entries_json TEXT NOT NULL
        );
        CREATE TABLE random_draws (
          revision INTEGER PRIMARY KEY,
          entry_id TEXT NOT NULL,
          gift_index INTEGER NOT NULL,
          amount_centavos INTEGER NOT NULL,
          pool_before_json TEXT NOT NULL,
          resolution TEXT CHECK(resolution IN ('kept', 'removed'))
        );
        CREATE UNIQUE INDEX random_draws_one_pending ON random_draws((1)) WHERE resolution IS NULL;
        PRAGMA user_version = 2;
      `);
    }
    await db.execAsync('COMMIT');
  } catch (error) {
    await rollback(db);
    throw error;
  }
}
