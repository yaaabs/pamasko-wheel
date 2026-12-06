import { mkdtempSync, rmdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { NodeSessionDatabase } from '../helpers/node-sqlite';
import { createSessionStore } from '../../src/storage/session-store';
import { initializeSessionDatabase } from '../../src/storage/database';

it('picks from the reusable default wheel, recovers a lost response and resolves once', async () => {
  const db = new NodeSessionDatabase(':memory:');
  const entropy = jest.fn(() => 3);
  const store = await createSessionStore(db, { nextUint32: entropy, now: () => 1 });
  try {
    const initial = await store.getRandomWheel();
    expect(initial.entries.map((entry) => entry.amountCentavos)).toEqual([5000, 10000, 20000, 30000, 50000, 100000]);
    db.commitFailure = 'after';
    await expect(store.changeRandomWheel(initial.revision, { type: 'spin' })).rejects.toThrow();
    const saved = await store.changeRandomWheel(initial.revision, { type: 'spin' });
    expect(saved.pending?.amountCentavos).toBe(30000);
    expect(entropy).toHaveBeenCalledTimes(1);

    const removal = { type: 'resolve', drawId: saved.pending!.id, remove: true } as const;
    db.commitFailure = 'before';
    await expect(store.changeRandomWheel(saved.revision, removal)).rejects.toThrow();
    expect(await store.getRandomWheel()).toEqual(saved);
    const removed = await store.changeRandomWheel(saved.revision, removal);
    expect(removed.entries[3].enabled).toBe(false);
    expect(await store.changeRandomWheel(saved.revision, removal)).toEqual(removed);
    const restored = await store.changeRandomWheel(removed.revision, { type: 'enable', id: removed.entries[3].id, enabled: true });
    const next = await store.changeRandomWheel(restored.revision, { type: 'spin' });
    expect(next.pending?.amountCentavos).toBe(30000);
    const closed = await store.changeRandomWheel(next.revision, { type: 'resolve', drawId: next.pending!.id, remove: false });
    expect(closed.entries).toEqual(initial.entries);
  } finally {
    await store.close();
  }
});

it('adds Random storage to a v1 database and preserves the pending Budgeted award', async () => {
  const db = new NodeSessionDatabase(':memory:');
  const store = await createSessionStore(db, { nextUint32: () => 0, now: () => 1 });
  try {
    await store.createSession({ id: 'budgeted', gifts: [{ amountCentavos: 5000, quantity: 1 }] });
    const award = await store.commitSpin('budgeted', 1);
    db.native.exec('DROP TABLE random_draws; DROP TABLE random_wheel; PRAGMA user_version = 1;');
    await initializeSessionDatabase(db);
    expect((await store.getActiveSession())?.pendingDraw).toEqual(award);
    expect((await store.getRandomWheel()).entries).toHaveLength(6);
    expect(db.native.prepare('PRAGMA user_version').get()).toEqual({ user_version: 2 });
  } finally {
    await store.close();
  }
});

it('reopens the same saved Random prize, then persists its removal and restoration', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'pamasko-random-'));
  const path = join(directory, 'wheel.db');
  const entropy = jest.fn(() => 3);
  const handles: NodeSessionDatabase[] = [];
  const open = async () => {
    const db = new NodeSessionDatabase(path);
    handles.push(db);
    return createSessionStore(db, { nextUint32: entropy, now: () => 1 });
  };
  try {
    const first = await open();
    const saved = await first.changeRandomWheel(0, { type: 'spin' });
    await first.close();

    const second = await open();
    expect(await second.getRandomWheel()).toEqual(saved);
    const draw = saved.pending!;
    await second.changeRandomWheel(saved.revision, { type: 'resolve', drawId: draw.id, remove: true });
    await second.close();

    const third = await open();
    const removed = await third.getRandomWheel();
    expect(removed.entries.find((entry) => entry.id === draw.entryId)?.enabled).toBe(false);
    const restored = await third.changeRandomWheel(removed.revision, { type: 'enable', id: draw.entryId, enabled: true });
    expect(restored.entries.find((entry) => entry.id === draw.entryId)?.enabled).toBe(true);
    expect(entropy).toHaveBeenCalledTimes(1);
    await third.close();
  } finally {
    await Promise.all(handles.map((handle) => handle.closeAsync()));
    for (const name of ['wheel.db', 'wheel.db-shm', 'wheel.db-wal']) rmSync(join(directory, name), { force: true });
    rmdirSync(directory);
  }
});

it('does not draw from an empty wheel or let stale spin input create another draw', async () => {
  const db = new NodeSessionDatabase(':memory:');
  const entropy = jest.fn(() => 0);
  const store = await createSessionStore(db, { nextUint32: entropy, now: () => 1 });
  try {
    let wheel = await store.getRandomWheel();
    const [spin, repeat] = await Promise.all([
      store.changeRandomWheel(wheel.revision, { type: 'spin' }),
      store.changeRandomWheel(wheel.revision, { type: 'spin' }),
    ]);
    expect(repeat).toEqual(spin);
    expect(entropy).toHaveBeenCalledTimes(1);
    wheel = await store.changeRandomWheel(spin.revision, { type: 'resolve', drawId: spin.pending!.id, remove: false });
    await expect(store.changeRandomWheel(0, { type: 'spin' })).rejects.toThrow('wheel changed');
    for (const entry of wheel.entries) {
      wheel = await store.changeRandomWheel(wheel.revision, { type: 'enable', id: entry.id, enabled: false });
    }
    await expect(store.changeRandomWheel(wheel.revision, { type: 'spin' })).rejects.toThrow('restore a prize');
    await expect(store.changeRandomWheel(wheel.revision, { type: 'add', amountCentavos: 5000 })).rejects.toThrow('already exists');
    expect(entropy).toHaveBeenCalledTimes(1);
  } finally {
    await store.close();
  }
});
