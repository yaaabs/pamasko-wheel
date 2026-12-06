import type { SessionStore } from './session-store';

// The browser landing page points to Expo Go. Native sessions use device SQLite.
export async function openSessionStore(): Promise<SessionStore> {
  throw new Error('Sessions require Android or iOS.');
}
