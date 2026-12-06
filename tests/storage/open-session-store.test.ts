import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { openSessionStore } from '../../src/storage/open-session-store';
import { NodeSessionDatabase } from '../helpers/node-sqlite';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

it('opens a dedicated Expo handle and transfers its lifetime to the store', async () => {
  const db = new NodeSessionDatabase(':memory:');
  jest.mocked(openDatabaseAsync).mockResolvedValueOnce(db as unknown as SQLiteDatabase);
  const store = await openSessionStore();
  try {
    expect(openDatabaseAsync).toHaveBeenCalledWith('pamasko-wheel.db', { useNewConnection: true });
    await store.createSession({ id: 'a', gifts: [{ amountCentavos: 100, quantity: 1 }] });
    expect((await store.getActiveSession())?.id).toBe('a');
  } finally {
    await store.close();
  }
  expect(db.closed).toBe(true);
});

it('closes its native handle when initialization rejects a newer schema', async () => {
  const db = new NodeSessionDatabase(':memory:');
  db.native.exec('PRAGMA user_version = 99');
  jest.mocked(openDatabaseAsync).mockResolvedValueOnce(db as unknown as SQLiteDatabase);
  await expect(openSessionStore()).rejects.toThrow(/version/i);
  expect(db.closed).toBe(true);
});
