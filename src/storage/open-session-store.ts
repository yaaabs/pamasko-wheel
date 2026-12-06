import { openDatabaseAsync } from 'expo-sqlite';

import { secureRandomUint32 } from '../services/random';
import { createSessionStore, type SessionStore } from './session-store';

/** Android/iOS entry point; the store owns and closes this uncached native handle. */
export async function openSessionStore(): Promise<SessionStore> {
  const db = await openDatabaseAsync('pamasko-wheel.db', { useNewConnection: true });
  try {
    return await createSessionStore(db, { nextUint32: secureRandomUint32, now: Date.now });
  } catch (error) {
    try { await db.closeAsync(); } catch { /* Preserve the initialization error. */ }
    throw error;
  }
}
