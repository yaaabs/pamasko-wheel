import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

import { createSessionStore, type SessionStore } from '../../src/storage/session-store';
import { NodeSessionDatabase } from '../helpers/node-sqlite';

jest.setTimeout(15000);

const sample = [
  { amountCentavos: 5000, quantity: 8 },
  { amountCentavos: 10000, quantity: 6 },
  { amountCentavos: 20000, quantity: 3 },
  { amountCentavos: 50000, quantity: 2 },
  { amountCentavos: 100000, quantity: 1 },
];
const small = [{ amountCentavos: 100, quantity: 5 }];
let directory: string;
let databasePath: string;
let stores: SessionStore[];
let connections: NodeSessionDatabase[];
let entropy: jest.Mock<number, []>;

async function open() {
  const db = new NodeSessionDatabase(databasePath);
  connections.push(db);
  const store = await createSessionStore(db, { nextUint32: entropy, now: () => 1700000000000 });
  stores.push(store);
  return { db, store };
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'pamasko-session-'));
  databasePath = join(directory, 'sessions.sqlite');
  stores = [];
  connections = [];
  entropy = jest.fn(() => 0);
});

afterEach(async () => {
  for (const store of stores) await store.close();
  for (const db of connections) await db.closeAsync();
  if (dirname(resolve(directory)) !== resolve(tmpdir()) || !basename(directory).startsWith('pamasko-session-')) {
    throw new Error('Refusing to remove an unexpected test directory.');
  }
  rmSync(directory, { recursive: true, force: true });
});

it('migrates a new database and creates an immutable configuration snapshot', async () => {
  const { store, db } = await open();
  expect(db.native.prepare('PRAGMA user_version').get()).toMatchObject({ user_version: 2 });
  const input = { id: 'session-a', gifts: [{ amountCentavos: 125, quantity: 3 }] };
  const pending = store.createSession(input);
  input.gifts[0].quantity = 99;
  const session = await pending;
  expect(session).toMatchObject({
    id: 'session-a', mode: 'budgeted', status: 'active', phase: 'ready', spinsPerTurn: 1,
    turnNumber: 1, drawCount: 0, remainingGiftCount: 3, remainingCentavos: 375,
    awardedCentavos: 0, pendingDraw: null,
  });
  expect(session.initialPool).toEqual([{ amountCentavos: 125, quantity: 3 }]);
  expect((await store.getActiveSession())?.id).toBe('session-a');
  expect(entropy).not.toHaveBeenCalled();
});

it('creates idempotently and never silently replaces an active session or configuration', async () => {
  const { store } = await open();
  const first = await store.createSession({ id: 'a', gifts: small });
  expect(await store.createSession({ id: 'a', gifts: small })).toEqual(first);
  await expect(store.createSession({ id: 'a', gifts: small, spinsPerTurn: 2 })).rejects.toThrow(/configuration/i);
  await expect(store.createSession({ id: 'b', gifts: small })).rejects.toThrow(/active/i);
  expect((await store.getActiveSession())?.id).toBe('a');
});

it('commits once, restores a pending result after reopen, and retains pre-draw geometry', async () => {
  const { store } = await open();
  await store.createSession({ id: 'a', gifts: sample });
  const draw = await store.commitSpin('a', 1);
  expect(draw).toMatchObject({ sessionId: 'a', ordinal: 1, giftIndex: 0, amountCentavos: 5000, poolBefore: sample, revealedAtMs: null });
  await store.close();
  const reopened = (await open()).store;
  const resumed = await reopened.getActiveSession();
  expect(resumed?.pendingDraw).toEqual(draw);
  expect(resumed).toMatchObject({ phase: 'awaiting-reveal', drawCount: 1, remainingGiftCount: 19, awardedCentavos: 5000 });
  expect(await reopened.commitSpin('a', 1)).toEqual(draw);
  expect(entropy).toHaveBeenCalledTimes(1);
});

it('deduplicates simultaneous requests and stale requests even after reveal and turn advance', async () => {
  const { store } = await open();
  await store.createSession({ id: 'a', gifts: small });
  const draws = await Promise.all([store.commitSpin('a', 1), store.commitSpin('a', 1), store.commitSpin('a', 1)]);
  expect(draws[1]).toEqual(draws[0]);
  expect(draws[2]).toEqual(draws[0]);
  await expect(store.commitSpin('a', 2)).rejects.toThrow(/reveal/i);
  const revealed = await store.revealSpin('a', 1);
  expect(revealed.phase).toBe('turn-complete');
  await expect(store.commitSpin('a', 2)).rejects.toThrow(/participant/i);
  await store.nextParticipant('a', 1);
  await store.commitSpin('a', 1);
  expect((await store.getSession('a'))?.drawCount).toBe(1);
  expect(entropy).toHaveBeenCalledTimes(1);
});

it('uses real SQLite locking across separate handles and allows safe retry', async () => {
  const first = (await open()).store;
  const second = (await open()).store;
  await first.createSession({ id: 'a', gifts: small });
  const results = await Promise.allSettled([first.commitSpin('a', 1), second.commitSpin('a', 1)]);
  expect(results.some((result) => result.status === 'fulfilled')).toBe(true);
  const recovered = await second.commitSpin('a', 1);
  expect(recovered.ordinal).toBe(1);
  expect((await first.getSession('a'))?.drawCount).toBe(1);
  expect(await first.listDraws('a')).toHaveLength(1);
  expect(entropy).toHaveBeenCalledTimes(1);
});

it('rolls back all writes when a real SQL trigger aborts the inventory update', async () => {
  const { store, db } = await open();
  await store.createSession({ id: 'a', gifts: small });
  db.native.exec("CREATE TRIGGER force_failure BEFORE UPDATE OF remaining_pool_json ON sessions BEGIN SELECT RAISE(ABORT, 'forced write failure'); END;");
  await expect(store.commitSpin('a', 1)).rejects.toThrow(/forced write failure/);
  expect(await store.listDraws('a')).toEqual([]);
  expect(await store.getSession('a')).toMatchObject({ drawCount: 0, remainingGiftCount: 5, pendingDraw: null });
  db.native.exec('DROP TRIGGER force_failure');
  expect((await store.commitSpin('a', 1)).ordinal).toBe(1);
});

it('returns no award on a failed commit and preserves inventory', async () => {
  const { store, db } = await open();
  await store.createSession({ id: 'a', gifts: small });
  db.commitFailure = 'before';
  await expect(store.commitSpin('a', 1)).rejects.toThrow('forced failure before commit');
  expect(await store.listDraws('a')).toEqual([]);
  expect(await store.getSession('a')).toMatchObject({ drawCount: 0, remainingGiftCount: 5, pendingDraw: null });
});

it('recovers a committed result after its response is lost without a redraw', async () => {
  const { store, db } = await open();
  await store.createSession({ id: 'a', gifts: small });
  db.commitFailure = 'after';
  await expect(store.commitSpin('a', 1)).rejects.toThrow('lost commit response');
  await store.close();
  const reopened = (await open()).store;
  expect(await reopened.commitSpin('a', 1)).toMatchObject({ ordinal: 1, amountCentavos: 100 });
  expect((await reopened.getSession('a'))?.remainingGiftCount).toBe(4);
  expect(entropy).toHaveBeenCalledTimes(1);
});

it('makes reveals/participant advancement idempotent and preserves full-turn leftovers', async () => {
  const { store } = await open();
  await store.createSession({ id: 'a', gifts: small, spinsPerTurn: 2 });
  await expect(store.nextParticipant('a', 1)).rejects.toThrow();
  await store.commitSpin('a', 1);
  await expect(store.abandonSession('a')).rejects.toThrow(/reveal/i);
  expect((await store.revealSpin('a', 1)).phase).toBe('ready');
  await expect(store.nextParticipant('a', 1)).rejects.toThrow();
  await store.commitSpin('a', 2);
  const turn = await store.revealSpin('a', 2);
  expect(turn.phase).toBe('turn-complete');
  expect(await store.revealSpin('a', 2)).toEqual(turn);
  const next = await store.nextParticipant('a', 1);
  expect(next.turnNumber).toBe(2);
  expect(await store.nextParticipant('a', 1)).toEqual(next);
  await store.commitSpin('a', 3);
  await store.revealSpin('a', 3);
  await store.commitSpin('a', 4);
  expect((await store.getSession('a'))?.status).toBe('active');
  const summary = await store.revealSpin('a', 4);
  expect(summary).toMatchObject({ status: 'completed', phase: 'completed', drawCount: 4, completedTurns: 2, remainingGiftCount: 1, awardedCentavos: 400 });
  await expect(store.commitSpin('a', 5)).rejects.toThrow(/active|completed/i);
  expect(await store.getActiveSession()).toBeNull();
  expect((await store.listSessions())[0]).toEqual(summary);
});

it('finishes the sample pool with exactly 20 durable awards totaling 360,000 centavos', async () => {
  const { store } = await open();
  await store.createSession({ id: 'sample', gifts: sample });
  for (let ordinal = 1; ordinal <= 20; ordinal += 1) {
    await store.commitSpin('sample', ordinal);
    const session = await store.revealSpin('sample', ordinal);
    if (session.phase === 'turn-complete') await store.nextParticipant('sample', session.turnNumber);
  }
  expect(await store.getSession('sample')).toMatchObject({ status: 'completed', drawCount: 20, awardedCentavos: 360000, remainingGiftCount: 0, completedTurns: 20 });
  expect(await store.listDraws('sample')).toHaveLength(20);
  await expect(store.commitSpin('sample', 21)).rejects.toThrow();
});

it('keeps abandoned/completed history across reopen and paginates ties deterministically', async () => {
  const { store } = await open();
  for (const id of ['a', 'b', 'c']) {
    await store.createSession({ id, gifts: small });
    await store.abandonSession(id);
  }
  await store.close();
  const reopened = (await open()).store;
  expect((await reopened.listSessions({ limit: 2 })).map((session) => session.id)).toEqual(['c', 'b']);
  expect((await reopened.listSessions({ limit: 2, before: 'b' })).map((session) => session.id)).toEqual(['a']);
  expect((await reopened.getSession('a'))?.status).toBe('abandoned');
  await expect(reopened.listSessions({ before: 'missing' })).rejects.toThrow();
  await expect(reopened.listSessions({ limit: 101 })).rejects.toThrow();
});

it('uses bound parameters for SQL-like IDs and returns missing sessions explicitly', async () => {
  const { store } = await open();
  const id = "id'); DROP TABLE sessions; --";
  await store.createSession({ id, gifts: small });
  expect((await store.getSession(id))?.id).toBe(id);
  expect(await store.getSession('missing')).toBeNull();
  await expect(store.commitSpin('missing', 1)).rejects.toThrow(/not found/i);
});

it.each([
  { id: '', gifts: small }, { id: 'x'.repeat(129), gifts: small },
  { id: 'a\u0000b', gifts: small }, { id: 'a\nb', gifts: small },
  { id: 'a', gifts: [] }, { id: 'a', gifts: [{ amountCentavos: 100, quantity: 0 }] },
  { id: 'a', gifts: small, spinsPerTurn: 0 }, { id: 'a', gifts: small, spinsPerTurn: 1.5 },
  { id: 'a', gifts: small, spinsPerTurn: 6 },
  { id: 'a', gifts: small, mode: 'classic' },
  { id: 'a', gifts: [{ amountCentavos: 100, quantity: 1001 }] },
  { id: 'a', gifts: Array.from({ length: 51 }, (_, index) => ({ amountCentavos: index + 1, quantity: 1 })) },
])('rejects invalid session configuration without partial writes: %j', async (config) => {
  const { store } = await open();
  await expect(store.createSession(config)).rejects.toThrow();
  expect(await store.getActiveSession()).toBeNull();
  expect(await store.listSessions()).toEqual([]);
});

it('fails closed on corrupt stored inventory and invalid ordinals without requesting randomness', async () => {
  const { store, db } = await open();
  await store.createSession({ id: 'a', gifts: small });
  for (const ordinal of [0, -1, 1.5, NaN, 2]) await expect(store.commitSpin('a', ordinal)).rejects.toThrow();
  db.native.prepare('UPDATE sessions SET remaining_pool_json = ? WHERE id = ?').run('invalid-json', 'a');
  await expect(store.getSession('a')).rejects.toThrow(/saved|stored|corrupt|JSON/i);
  await expect(store.commitSpin('a', 1)).rejects.toThrow();
  expect(entropy).not.toHaveBeenCalled();
});

it('rejects future schema versions without wiping data', async () => {
  const db = new NodeSessionDatabase(databasePath);
  connections.push(db);
  db.native.exec('CREATE TABLE marker(value TEXT); INSERT INTO marker VALUES (\'keep\'); PRAGMA user_version = 99;');
  await expect(createSessionStore(db, { nextUint32: entropy, now: () => 1 })).rejects.toThrow(/version/i);
  expect(db.native.prepare('SELECT value FROM marker').get()).toMatchObject({ value: 'keep' });
  expect(db.native.prepare('PRAGMA user_version').get()).toMatchObject({ user_version: 99 });
});

it('rolls back a failed schema migration instead of leaving half a schema', async () => {
  const db = new NodeSessionDatabase(databasePath);
  connections.push(db);
  db.native.exec('CREATE TABLE session_draws(marker TEXT);');
  await expect(createSessionStore(db, { nextUint32: entropy, now: () => 1 })).rejects.toThrow();
  expect(db.native.prepare("SELECT name FROM sqlite_master WHERE name = 'sessions'").get()).toBeUndefined();
  expect(db.native.prepare('PRAGMA user_version').get()).toMatchObject({ user_version: 0 });
});

it('rejects operations after close and tolerates repeated close', async () => {
  const { store } = await open();
  await store.close();
  await store.close();
  await expect(store.getActiveSession()).rejects.toThrow(/closed/i);
});

it('does not let a stale reveal acknowledge the next pending result', async () => {
  const { store } = await open();
  await store.createSession({ id: 'a', gifts: small });
  await store.commitSpin('a', 1);
  await store.revealSpin('a', 1);
  await store.nextParticipant('a', 1);
  const second = await store.commitSpin('a', 2);
  expect((await store.revealSpin('a', 1)).pendingDraw).toEqual(second);
  expect((await store.nextParticipant('a', 1)).pendingDraw).toEqual(second);
  await expect(store.commitSpin('a', 3)).rejects.toThrow(/reveal/i);
  expect((await store.getSession('a'))?.drawCount).toBe(2);
});

it('enforces unique active/pending records and foreign keys in SQLite itself', async () => {
  const { store, db } = await open();
  await store.createSession({ id: 'a', gifts: small });
  expect(() => db.native.exec("INSERT INTO sessions SELECT 'other', status, created_at_ms, spins_per_turn, turn_number, draw_count, initial_pool_json, remaining_pool_json FROM sessions WHERE id = 'a'" )).toThrow(/UNIQUE/);
  expect(() => db.native.exec('UPDATE sessions SET spins_per_turn = 1.5')).toThrow(/CHECK/);
  await store.commitSpin('a', 1);
  expect(() => db.native.exec('UPDATE session_draws SET amount_centavos = 1.5')).toThrow(/CHECK/);
  expect(() => db.native.exec('INSERT INTO session_draws SELECT session_id, 2, gift_index, amount_centavos, pool_before_json, committed_at_ms, revealed_at_ms FROM session_draws')).toThrow(/UNIQUE/);
  expect(() => db.native.exec("INSERT INTO session_draws SELECT 'missing', 1, gift_index, amount_centavos, pool_before_json, committed_at_ms, 1 FROM session_draws")).toThrow(/FOREIGN KEY/);
});

it.each([[1, 1], [2, 1], [5, 2], [7, 3], [3, 3]])(
  'resumes each committed spin and conserves inventory for %s gifts with %s spins per turn',
  async (count, spinsPerTurn) => {
    let store = (await open()).store;
    await store.createSession({ id: 'a', gifts: [{ amountCentavos: 125, quantity: count }], spinsPerTurn });
    const expectedDraws = Math.floor(count / spinsPerTurn) * spinsPerTurn;
    for (let ordinal = 1; ordinal <= expectedDraws; ordinal += 1) {
      const draw = await store.commitSpin('a', ordinal);
      const calls = entropy.mock.calls.length;
      await store.close();
      store = (await open()).store;
      expect((await store.getActiveSession())?.pendingDraw).toEqual(draw);
      expect(await store.commitSpin('a', ordinal)).toEqual(draw);
      expect(entropy).toHaveBeenCalledTimes(calls);
      const snapshot = await store.revealSpin('a', ordinal);
      if (snapshot.phase === 'turn-complete') await store.nextParticipant('a', snapshot.turnNumber);
    }
    expect(await store.getSession('a')).toMatchObject({
      status: 'completed', drawCount: expectedDraws,
      remainingGiftCount: count % spinsPerTurn,
      remainingCentavos: (count % spinsPerTurn) * 125,
      awardedCentavos: expectedDraws * 125,
    });
  },
);

it('rolls back entropy failure and refuses to manufacture a pending result', async () => {
  const { store } = await open();
  await store.createSession({ id: 'a', gifts: small });
  entropy.mockImplementationOnce(() => { throw new Error('entropy unavailable'); });
  await expect(store.commitSpin('a', 1)).rejects.toThrow('entropy unavailable');
  expect(await store.getSession('a')).toMatchObject({ drawCount: 0, remainingGiftCount: 5, pendingDraw: null });
  expect(await store.listDraws('a')).toEqual([]);
});

it('rejects corrupt pending geometry instead of generating a replacement award', async () => {
  const { store, db } = await open();
  await store.createSession({ id: 'a', gifts: small });
  await store.commitSpin('a', 1);
  db.native.exec("UPDATE session_draws SET pool_before_json = '[]'");
  await expect(store.getActiveSession()).rejects.toThrow();
  await expect(store.commitSpin('a', 1)).rejects.toThrow();
  expect(entropy).toHaveBeenCalledTimes(1);
});

it('paginates draw history without repeating or skipping records', async () => {
  const { store } = await open();
  await store.createSession({ id: 'a', gifts: small, spinsPerTurn: 5 });
  for (let ordinal = 1; ordinal <= 5; ordinal += 1) {
    await store.commitSpin('a', ordinal);
    await store.revealSpin('a', ordinal);
  }
  expect((await store.listDraws('a', { limit: 2 })).map((draw) => draw.ordinal)).toEqual([1, 2]);
  expect((await store.listDraws('a', { limit: 2, afterOrdinal: 2 })).map((draw) => draw.ordinal)).toEqual([3, 4]);
  expect((await store.listDraws('a', { limit: 2, afterOrdinal: 4 })).map((draw) => draw.ordinal)).toEqual([5]);
});

it('retains completed history after reopening and never resets it on a repeated create', async () => {
  const { store } = await open();
  const config = { id: 'finished', gifts: [{ amountCentavos: 125, quantity: 1 }] };
  await store.createSession(config);
  await store.commitSpin('finished', 1);
  const completed = await store.revealSpin('finished', 1);
  await store.close();
  const reopened = (await open()).store;
  expect(await reopened.getSession('finished')).toEqual(completed);
  expect(await reopened.createSession(config)).toEqual(completed);
  expect((await reopened.listSessions())[0]).toEqual(completed);
  await reopened.createSession({ id: 'new-session', gifts: small });
  expect((await reopened.getActiveSession())?.id).toBe('new-session');
  expect((await reopened.getSession('finished'))?.drawCount).toBe(1);
});

it('rejects an invalid clock without storing a partial session or poisoning the queue', async () => {
  const db = new NodeSessionDatabase(databasePath);
  connections.push(db);
  let now = NaN;
  const store = await createSessionStore(db, { nextUint32: entropy, now: () => now });
  stores.push(store);
  await expect(store.createSession({ id: 'a', gifts: small })).rejects.toThrow(/Timestamp/);
  expect(await store.getActiveSession()).toBeNull();
  now = 1000;
  expect((await store.createSession({ id: 'a', gifts: small })).createdAtMs).toBe(1000);
});

it('rejects denomination corruption even when total gift count and value still balance', async () => {
  const { store, db } = await open();
  const gifts = [
    { amountCentavos: 100, quantity: 1 },
    { amountCentavos: 200, quantity: 2 },
    { amountCentavos: 300, quantity: 1 },
  ];
  entropy.mockReturnValueOnce(0).mockReturnValueOnce(2);
  await store.createSession({ id: 'a', gifts });
  for (const ordinal of [1, 2]) {
    await store.commitSpin('a', ordinal);
    await store.revealSpin('a', ordinal);
    await store.nextParticipant('a', ordinal);
  }
  db.native.prepare('UPDATE sessions SET remaining_pool_json = ? WHERE id = ?').run(JSON.stringify([
    { amountCentavos: 100, quantity: 1 },
    { amountCentavos: 200, quantity: 0 },
    { amountCentavos: 300, quantity: 1 },
  ]), 'a');
  await expect(store.getSession('a')).rejects.toThrow(/inconsistent/i);
  await expect(store.commitSpin('a', 3)).rejects.toThrow(/inconsistent/i);
  expect(entropy).toHaveBeenCalledTimes(2);
});

it.each(['not-json', '[]'])(
  'rejects corrupt already-revealed history (%s) before a subsequent award',
  async (poolBefore) => {
    const { store, db } = await open();
    await store.createSession({ id: 'a', gifts: small });
    await store.commitSpin('a', 1);
    await store.revealSpin('a', 1);
    await store.nextParticipant('a', 1);
    db.native.prepare('UPDATE session_draws SET pool_before_json = ?').run(poolBefore);
    await expect(store.getActiveSession()).rejects.toThrow();
    await expect(store.commitSpin('a', 2)).rejects.toThrow();
    expect(entropy).toHaveBeenCalledTimes(1);
  },
);

it('audits the maximum supported history across page boundaries and rejects later-page corruption', async () => {
  const { store, db } = await open();
  const gifts = Array.from({ length: 50 }, (_, index) => ({ amountCentavos: (index + 1) * 100, quantity: 20 }));
  await store.createSession({ id: 'bounded', gifts, spinsPerTurn: 1000 });
  let remaining = gifts.map((gift) => ({ ...gift }));
  const insert = db.native.prepare('INSERT INTO session_draws VALUES (?, ?, ?, ?, ?, ?, ?)');
  db.native.exec('BEGIN IMMEDIATE');
  for (let ordinal = 1; ordinal <= 1000; ordinal += 1) {
    const index = Math.floor((ordinal - 1) / 20);
    insert.run('bounded', ordinal, index, remaining[index].amountCentavos, JSON.stringify(remaining), 1700000000000, 1700000000000);
    remaining = remaining.map((gift, giftIndex) => ({ ...gift, quantity: gift.quantity - (giftIndex === index ? 1 : 0) }));
  }
  db.native.prepare('UPDATE sessions SET status = ?, draw_count = ?, remaining_pool_json = ? WHERE id = ?').run('completed', 1000, JSON.stringify(remaining), 'bounded');
  db.native.exec('COMMIT');
  expect(await store.getSession('bounded')).toMatchObject({ status: 'completed', completedTurns: 1, drawCount: 1000, remainingGiftCount: 0, awardedCentavos: 2550000 });
  db.native.exec("UPDATE session_draws SET pool_before_json = '[]' WHERE ordinal = 101");
  await expect(store.getSession('bounded')).rejects.toThrow();
  expect(entropy).not.toHaveBeenCalled();
});
