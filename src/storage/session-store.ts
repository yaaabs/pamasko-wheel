import { drawGift, inspectGiftPool, type GiftPool } from '../domain/gifts';
import type { Uint32Source } from '../domain/random';
import {
  inspectSessionConfig, MAX_SESSION_DENOMINATIONS, MAX_SESSION_GIFTS,
  validateInteger, validateSessionId,
  type SessionConfig, type SessionDraw, type SessionSnapshot, type SessionStatus,
} from '../domain/session';
import { initializeSessionDatabase, rollback, type SessionDatabase } from './database';
import type { RandomWheelCommand } from '../domain/random-wheel';
import { changeRandomWheel, readRandomWheel } from './random-wheel';

type SessionRow = {
  id: string; status: SessionStatus; created_at_ms: number;
  spins_per_turn: number; turn_number: number; draw_count: number;
  initial_pool_json: string; remaining_pool_json: string;
};
type DrawRow = {
  session_id: string; ordinal: number; gift_index: number; amount_centavos: number;
  pool_before_json: string; committed_at_ms: number; revealed_at_ms: number | null;
};
type Dependencies = { nextUint32: Uint32Source; now: () => number };

function readPool(json: string): GiftPool {
  if (typeof json !== 'string' || json.length > 16384) throw new Error('Saved inventory is invalid.');
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed) || parsed.length > MAX_SESSION_DENOMINATIONS) throw new Error();
    const inventory = inspectGiftPool(parsed);
    if (inventory.giftCount > MAX_SESSION_GIFTS) throw new Error();
    return inventory.gifts;
  } catch {
    throw new Error('Saved inventory is corrupt; no draw was made.');
  }
}

function readDraw(row: DrawRow, session: SessionConfig): SessionDraw {
  const poolBefore = readPool(row.pool_before_json);
  const before = inspectGiftPool(poolBefore);
  const initial = inspectGiftPool(session.gifts);
  validateInteger(row.ordinal, 1, initial.giftCount, 'Saved draw ordinal');
  validateInteger(row.gift_index, 0, poolBefore.length - 1, 'Saved gift index');
  validateInteger(row.committed_at_ms, 0, Number.MAX_SAFE_INTEGER, 'Saved commit timestamp');
  if (row.revealed_at_ms !== null) validateInteger(row.revealed_at_ms, 0, Number.MAX_SAFE_INTEGER, 'Saved reveal timestamp');
  if (row.session_id !== session.id || before.giftCount !== initial.giftCount - row.ordinal + 1 ||
      poolBefore.length !== session.gifts.length ||
      poolBefore.some((gift, index) => gift.amountCentavos !== session.gifts[index].amountCentavos || gift.quantity > session.gifts[index].quantity) ||
      poolBefore[row.gift_index].quantity < 1 || poolBefore[row.gift_index].amountCentavos !== row.amount_centavos) {
    throw new Error('Saved draw is inconsistent; no replacement result was generated.');
  }
  return {
    sessionId: row.session_id, ordinal: row.ordinal, giftIndex: row.gift_index,
    amountCentavos: row.amount_centavos, poolBefore,
    committedAtMs: row.committed_at_ms, revealedAtMs: row.revealed_at_ms,
  };
}

export async function createSessionStore(db: SessionDatabase, dependencies: Dependencies): Promise<SessionStore> {
  await initializeSessionDatabase(db);
  return new SessionStore(db, dependencies);
}

/** Owns one dedicated connection. Do not issue unrelated queries on that handle. */
export class SessionStore {
  private tail: Promise<unknown> = Promise.resolve();
  private closing: Promise<void> | null = null;

  constructor(private readonly db: SessionDatabase, private readonly dependencies: Dependencies) {}

  private transaction<T>(write: boolean, work: () => Promise<T>): Promise<T> {
    if (this.closing) return Promise.reject(new Error('Session store is closed.'));
    const operation = this.tail.then(async () => {
      await this.db.execAsync(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
      try {
        const result = await work();
        await this.db.execAsync('COMMIT');
        return result;
      } catch (error) {
        await rollback(this.db);
        throw error;
      }
    });
    this.tail = operation.catch(() => undefined);
    return operation;
  }

  private timestamp(): number {
    const now = this.dependencies.now();
    validateInteger(now, 0, Number.MAX_SAFE_INTEGER, 'Timestamp');
    return now;
  }

  getRandomWheel() {
    return this.transaction(false, () => readRandomWheel(this.db));
  }

  changeRandomWheel(revision: number, command: RandomWheelCommand) {
    return this.transaction(true, () => changeRandomWheel(this.db, this.dependencies.nextUint32, revision, command));
  }

  private async auditDraws(config: SessionConfig) {
    let remainingPool = config.gifts;
    let drawCount = 0;
    let awardedCentavos = 0;
    let pendingDraw: SessionDraw | null = null;
    // Validate the saved chain in bounded pages, including already-revealed geometry.
    // Totals alone cannot detect denomination swaps with the same count and value.
    while (true) {
      const rows = await this.db.getAllAsync<DrawRow>(
        'SELECT * FROM session_draws WHERE session_id = ? AND ordinal > ? ORDER BY ordinal LIMIT 100',
        [config.id, drawCount],
      );
      for (const row of rows) {
        const draw = readDraw(row, config);
        if (draw.ordinal !== drawCount + 1 || pendingDraw || JSON.stringify(draw.poolBefore) !== JSON.stringify(remainingPool)) {
          throw new Error('Saved draw history is inconsistent; no draw was made.');
        }
        remainingPool = remainingPool.map((gift, index) => ({
          amountCentavos: gift.amountCentavos,
          quantity: gift.quantity - (index === draw.giftIndex ? 1 : 0),
        }));
        drawCount += 1;
        awardedCentavos += draw.amountCentavos;
        if (draw.revealedAtMs === null) pendingDraw = draw;
      }
      if (rows.length < 100) break;
    }
    return { remainingPool, drawCount, awardedCentavos, pendingDraw };
  }

  private async snapshot(id: string): Promise<SessionSnapshot | null> {
    const row = await this.db.getFirstAsync<SessionRow>('SELECT * FROM sessions WHERE id = ?', [id]);
    if (!row) return null;
    const config = inspectSessionConfig({ id: row.id, gifts: readPool(row.initial_pool_json), spinsPerTurn: row.spins_per_turn });
    const remainingPool = readPool(row.remaining_pool_json);
    const initial = inspectGiftPool(config.gifts);
    const remaining = inspectGiftPool(remainingPool);
    validateInteger(row.created_at_ms, 0, Number.MAX_SAFE_INTEGER, 'Saved creation timestamp');
    validateInteger(row.turn_number, 1, MAX_SESSION_GIFTS, 'Saved participant number');
    validateInteger(row.draw_count, 0, initial.giftCount, 'Saved draw count');
    const ledger = await this.auditDraws(config);
    const { pendingDraw } = ledger;
    const turnEnd = row.turn_number * config.spinsPerTurn;
    if (!['active', 'completed', 'abandoned'].includes(row.status) ||
        remainingPool.length !== config.gifts.length ||
        remainingPool.some((gift, index) => gift.amountCentavos !== config.gifts[index].amountCentavos || gift.quantity > config.gifts[index].quantity) ||
        row.draw_count !== initial.giftCount - remaining.giftCount ||
        ledger.drawCount !== row.draw_count || JSON.stringify(ledger.remainingPool) !== JSON.stringify(remainingPool) ||
        ledger.awardedCentavos !== initial.totalCentavos - remaining.totalCentavos ||
        row.draw_count < turnEnd - config.spinsPerTurn || row.draw_count > turnEnd ||
        (pendingDraw && (pendingDraw.ordinal !== row.draw_count || JSON.stringify(remainingPool) !== JSON.stringify(
          pendingDraw.poolBefore.map((gift, index) => ({ amountCentavos: gift.amountCentavos, quantity: gift.quantity - (index === pendingDraw.giftIndex ? 1 : 0) })),
        ))) ||
        (row.status !== 'active' && pendingDraw) ||
        (row.status === 'active' && remaining.giftCount < turnEnd - row.draw_count) ||
        (row.status === 'completed' && (row.draw_count !== turnEnd || remaining.giftCount >= config.spinsPerTurn)) ||
        (row.status === 'active' && !pendingDraw && row.draw_count === turnEnd && remaining.giftCount < config.spinsPerTurn)) {
      throw new Error('Saved session is inconsistent; no draw was made.');
    }
    const phase = row.status !== 'active' ? row.status : pendingDraw ? 'awaiting-reveal' : row.draw_count === turnEnd ? 'turn-complete' : 'ready';
    return {
      id, mode: 'budgeted', status: row.status, phase, createdAtMs: row.created_at_ms,
      spinsPerTurn: config.spinsPerTurn, turnNumber: row.turn_number,
      completedTurns: Math.floor((row.draw_count - (pendingDraw ? 1 : 0)) / config.spinsPerTurn),
      drawCount: row.draw_count, awardedCentavos: ledger.awardedCentavos,
      initialPool: config.gifts, remainingPool,
      remainingGiftCount: remaining.giftCount, remainingCentavos: remaining.totalCentavos, pendingDraw,
    };
  }

  private async requireSession(id: string): Promise<SessionSnapshot> {
    const session = await this.snapshot(id);
    if (!session) throw new Error('Session not found.');
    return session;
  }

  async createSession(input: unknown): Promise<SessionSnapshot> {
    const config = inspectSessionConfig(input);
    return this.transaction(true, async () => {
      const existing = await this.snapshot(config.id);
      if (existing) {
        if (existing.spinsPerTurn !== config.spinsPerTurn || JSON.stringify(existing.initialPool) !== JSON.stringify(config.gifts)) {
          throw new Error('Session ID already exists with a different configuration.');
        }
        return existing;
      }
      if (await this.db.getFirstAsync('SELECT id FROM sessions WHERE status = ?', ['active'])) {
        throw new Error('An active session must be finished or explicitly abandoned first.');
      }
      const pool = JSON.stringify(config.gifts);
      await this.db.runAsync(
        'INSERT INTO sessions(id, status, created_at_ms, spins_per_turn, turn_number, draw_count, initial_pool_json, remaining_pool_json) VALUES (?, ?, ?, ?, 1, 0, ?, ?)',
        [config.id, 'active', this.timestamp(), config.spinsPerTurn, pool, pool],
      );
      return this.requireSession(config.id);
    });
  }

  async getSession(id: string): Promise<SessionSnapshot | null> {
    validateSessionId(id);
    return this.transaction(false, () => this.snapshot(id));
  }

  async getActiveSession(): Promise<SessionSnapshot | null> {
    return this.transaction(false, async () => {
      const row = await this.db.getFirstAsync<{ id: string }>('SELECT id FROM sessions WHERE status = ?', ['active']);
      return row ? this.requireSession(row.id) : null;
    });
  }

  async commitSpin(id: string, ordinal: number): Promise<SessionDraw> {
    validateSessionId(id);
    validateInteger(ordinal, 1, MAX_SESSION_GIFTS, 'Spin ordinal');
    return this.transaction(true, async () => {
      const session = await this.requireSession(id);
      const existing = await this.db.getFirstAsync<DrawRow>('SELECT * FROM session_draws WHERE session_id = ? AND ordinal = ?', [id, ordinal]);
      if (existing) return readDraw(existing, { id, gifts: session.initialPool, spinsPerTurn: session.spinsPerTurn });
      if (session.status !== 'active') throw new Error('Session is no longer active.');
      if (session.pendingDraw) throw new Error('Reveal the pending gift before starting another spin.');
      if (session.phase === 'turn-complete') throw new Error('Advance to the next participant before spinning.');
      if (ordinal !== session.drawCount + 1) throw new Error('Spin ordinal does not match the next logical spin.');

      const result = drawGift(session.remainingPool, this.dependencies.nextUint32);
      const committedAtMs = this.timestamp();
      await this.db.runAsync(
        'INSERT INTO session_draws(session_id, ordinal, gift_index, amount_centavos, pool_before_json, committed_at_ms, revealed_at_ms) VALUES (?, ?, ?, ?, ?, ?, NULL)',
        [id, ordinal, result.giftIndex, result.amountCentavos, JSON.stringify(session.remainingPool), committedAtMs],
      );
      const update = await this.db.runAsync(
        'UPDATE sessions SET remaining_pool_json = ?, draw_count = ? WHERE id = ? AND draw_count = ? AND status = ?',
        [JSON.stringify(result.remainingPool), ordinal, id, session.drawCount, 'active'],
      );
      if (update.changes !== 1) throw new Error('Session changed before the award could be saved.');
      return { sessionId: id, ordinal, giftIndex: result.giftIndex, amountCentavos: result.amountCentavos, poolBefore: session.remainingPool, committedAtMs, revealedAtMs: null };
    });
  }

  async revealSpin(id: string, ordinal: number): Promise<SessionSnapshot> {
    validateSessionId(id);
    validateInteger(ordinal, 1, MAX_SESSION_GIFTS, 'Spin ordinal');
    return this.transaction(true, async () => {
      const session = await this.requireSession(id);
      const draw = await this.db.getFirstAsync<DrawRow>('SELECT * FROM session_draws WHERE session_id = ? AND ordinal = ?', [id, ordinal]);
      if (!draw) throw new Error('Saved draw not found.');
      readDraw(draw, { id, gifts: session.initialPool, spinsPerTurn: session.spinsPerTurn });
      if (draw.revealed_at_ms !== null) return session;
      if (session.pendingDraw?.ordinal !== ordinal) throw new Error('Only the pending draw may be revealed.');
      await this.db.runAsync('UPDATE session_draws SET revealed_at_ms = ? WHERE session_id = ? AND ordinal = ? AND revealed_at_ms IS NULL', [this.timestamp(), id, ordinal]);
      if (session.drawCount === session.turnNumber * session.spinsPerTurn && session.remainingGiftCount < session.spinsPerTurn) {
        await this.db.runAsync('UPDATE sessions SET status = ? WHERE id = ?', ['completed', id]);
      }
      return this.requireSession(id);
    });
  }

  async nextParticipant(id: string, expectedTurn: number): Promise<SessionSnapshot> {
    validateSessionId(id);
    validateInteger(expectedTurn, 1, MAX_SESSION_GIFTS, 'Participant number');
    return this.transaction(true, async () => {
      const session = await this.requireSession(id);
      if (expectedTurn < session.turnNumber) return session;
      if (expectedTurn !== session.turnNumber || session.status !== 'active' || session.phase !== 'turn-complete') {
        throw new Error('The current participant must finish and reveal every gift before advancing.');
      }
      await this.db.runAsync('UPDATE sessions SET turn_number = turn_number + 1 WHERE id = ?', [id]);
      return this.requireSession(id);
    });
  }

  async abandonSession(id: string): Promise<SessionSnapshot> {
    validateSessionId(id);
    return this.transaction(true, async () => {
      const session = await this.requireSession(id);
      if (session.pendingDraw) throw new Error('Reveal the committed gift before abandoning the session.');
      if (session.status === 'active') await this.db.runAsync('UPDATE sessions SET status = ? WHERE id = ?', ['abandoned', id]);
      return this.requireSession(id);
    });
  }

  async listSessions(options: { limit?: number; before?: string } = {}): Promise<SessionSnapshot[]> {
    const limit = options.limit ?? 20;
    const before = options.before;
    validateInteger(limit, 1, 100, 'History page size');
    if (before !== undefined) validateSessionId(before);
    return this.transaction(false, async () => {
      const cursor = before === undefined ? null : await this.db.getFirstAsync<{ created_at_ms: number }>('SELECT created_at_ms FROM sessions WHERE id = ?', [before]);
      if (before !== undefined && !cursor) throw new Error('History cursor not found.');
      const rows = cursor
        ? await this.db.getAllAsync<{ id: string }>('SELECT id FROM sessions WHERE created_at_ms < ? OR (created_at_ms = ? AND id < ?) ORDER BY created_at_ms DESC, id DESC LIMIT ?', [cursor.created_at_ms, cursor.created_at_ms, before!, limit])
        : await this.db.getAllAsync<{ id: string }>('SELECT id FROM sessions ORDER BY created_at_ms DESC, id DESC LIMIT ?', [limit]);
      const sessions: SessionSnapshot[] = [];
      for (const row of rows) sessions.push(await this.requireSession(row.id));
      return sessions;
    });
  }

  async listDraws(id: string, options: { limit?: number; afterOrdinal?: number } = {}): Promise<SessionDraw[]> {
    validateSessionId(id);
    const limit = options.limit ?? 50;
    const after = options.afterOrdinal ?? 0;
    validateInteger(limit, 1, 100, 'Draw page size');
    validateInteger(after, 0, MAX_SESSION_GIFTS, 'Draw cursor');
    return this.transaction(false, async () => {
      const session = await this.requireSession(id);
      const rows = await this.db.getAllAsync<DrawRow>('SELECT * FROM session_draws WHERE session_id = ? AND ordinal > ? ORDER BY ordinal LIMIT ?', [id, after, limit]);
      return rows.map((row) => readDraw(row, { id, gifts: session.initialPool, spinsPerTurn: session.spinsPerTurn }));
    });
  }

  close(): Promise<void> {
    if (!this.closing) this.closing = this.tail.then(() => this.db.closeAsync());
    return this.closing;
  }
}
