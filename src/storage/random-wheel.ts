import {
  defaultRandomPrizes, MAX_RANDOM_PESOS, MAX_RANDOM_PRIZES, randomPrizePool,
  type RandomPrize, type RandomWheelCommand, type RandomWheelSnapshot,
} from '../domain/random-wheel';
import { inspectGiftPool } from '../domain/gifts';
import { randomIndex, type Uint32Source } from '../domain/random';
import { validateInteger, validateSessionId } from '../domain/session';
import type { SessionDatabase } from './database';

type WheelRow = { revision: number; entries_json: string };
type DrawRow = { revision: number; entry_id: string; amount_centavos: number; gift_index: number; pool_before_json: string; resolution: 'kept' | 'removed' | null };

function validateAmount(amount: number) {
  validateInteger(amount, 100, MAX_RANDOM_PESOS * 100, 'Prize amount in centavos');
  if (amount % 100 !== 0) throw new Error('Enter a whole-peso prize.');
}

function readEntries(json: string): RandomPrize[] {
  if (json.length > 16384) throw new Error('Saved prizes exceed the supported size.');
  const value: unknown = JSON.parse(json);
  if (!Array.isArray(value) || value.length > MAX_RANDOM_PRIZES) throw new Error('Invalid saved prizes.');
  const ids = new Set<string>();
  const amounts = new Set<number>();
  return value.map(({ id, amountCentavos, enabled }) => {
    validateSessionId(id);
    validateAmount(amountCentavos);
    if (typeof enabled !== 'boolean' || ids.has(id) || amounts.has(amountCentavos)) throw new Error('Invalid saved prizes.');
    ids.add(id);
    amounts.add(amountCentavos);
    return { id, amountCentavos, enabled };
  });
}

export async function readRandomWheel(db: SessionDatabase): Promise<RandomWheelSnapshot> {
  const wheel = await db.getFirstAsync<WheelRow>('SELECT revision, entries_json FROM random_wheel WHERE id = 1', []);
  const draw = await db.getFirstAsync<DrawRow>('SELECT * FROM random_draws WHERE resolution IS NULL', []);
  const entries = wheel ? readEntries(wheel.entries_json) : defaultRandomPrizes.map((entry) => ({ ...entry }));
  const revision = wheel?.revision ?? 0;
  validateInteger(revision, 0, Number.MAX_SAFE_INTEGER, 'Wheel revision');
  if (!draw) return { entries, revision, pending: null };

  const eligible = entries.filter((entry) => entry.enabled);
  const poolBefore = inspectGiftPool(JSON.parse(draw.pool_before_json)).gifts;
  const winner = eligible[draw.gift_index];
  if (!wheel || revision !== draw.revision || !winner || winner.id !== draw.entry_id ||
      winner.amountCentavos !== draw.amount_centavos || poolBefore.length !== eligible.length ||
      poolBefore.some((gift, index) => gift.quantity !== 1 || gift.amountCentavos !== eligible[index].amountCentavos)) {
    throw new Error('Saved random draw is inconsistent.');
  }

  return { entries, revision, pending: {
    id: String(draw.revision), entryId: draw.entry_id, amountCentavos: draw.amount_centavos,
    giftIndex: draw.gift_index, poolBefore,
  } };
}

/** The caller serializes execution and commits the entire command as one transaction. */
export async function changeRandomWheel(
  db: SessionDatabase,
  nextUint32: Uint32Source,
  expectedRevision: number,
  command: RandomWheelCommand,
): Promise<RandomWheelSnapshot> {
  const current = await readRandomWheel(db);
  if (expectedRevision !== current.revision) {
    if (command.type === 'spin' && current.pending && expectedRevision === current.revision - 1) return current;
    if (command.type === 'resolve' && current.pending?.id !== command.drawId && command.drawId === String(expectedRevision)) {
      const previous = await db.getFirstAsync<Pick<DrawRow, 'resolution'>>(
        'SELECT resolution FROM random_draws WHERE revision = ?', [expectedRevision]);
      if (previous?.resolution === (command.remove ? 'removed' : 'kept')) return current;
    }
    throw new Error('The wheel changed. Reload its saved state.');
  }

  const revision = current.revision + 1;
  validateInteger(revision, 1, Number.MAX_SAFE_INTEGER, 'Next wheel revision');
  let entries = current.entries;
  if (command.type === 'resolve') {
    const draw = current.pending;
    if (!draw || draw.id !== command.drawId) throw new Error('This result is no longer pending.');
    if (command.remove) {
      entries = entries.map((entry) => entry.id === draw.entryId ? { ...entry, enabled: false } : entry);
    }
    await db.runAsync('UPDATE random_draws SET resolution = ? WHERE revision = ?', [
      command.remove ? 'removed' : 'kept', current.revision,
    ]);
  } else {
    if (current.pending) throw new Error('Close the current result first.');
    if (command.type === 'spin') {
      const eligible = entries.filter((entry) => entry.enabled);
      if (!eligible.length) throw new Error('Add or restore a prize before spinning.');
      const index = randomIndex(eligible.length, nextUint32);
      const award = eligible[index];
      await db.runAsync('INSERT INTO random_draws VALUES (?, ?, ?, ?, ?, NULL)', [
        revision, award.id, index, award.amountCentavos, JSON.stringify(randomPrizePool(entries)),
      ]);
    } else if (command.type === 'enable') {
      const entry = entries.find((item) => item.id === command.id);
      if (!entry) throw new Error('Prize could not be found.');
      if (entry.enabled === command.enabled) return current;
      entries = entries.map((item) => item.id === entry.id ? { ...item, enabled: command.enabled } : item);
    } else {
      validateAmount(command.amountCentavos);
      const existingId = command.type === 'edit' ? command.id : null;
      if (entries.some((entry) => entry.id !== existingId && entry.amountCentavos === command.amountCentavos)) {
        throw new Error('This amount already exists. Restore it if it was removed.');
      }
      if (command.type === 'add') {
        if (entries.length >= MAX_RANDOM_PRIZES) throw new Error('The wheel supports up to 50 prizes.');
        entries = [...entries, { id: 'prize-' + revision, amountCentavos: command.amountCentavos, enabled: true }];
      } else {
        if (!entries.some((entry) => entry.id === existingId)) throw new Error('Prize could not be found.');
        entries = entries.map((entry) => entry.id === existingId ? { ...entry, amountCentavos: command.amountCentavos } : entry);
      }
    }
  }

  await db.runAsync(`INSERT INTO random_wheel(id, revision, entries_json) VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET revision = excluded.revision, entries_json = excluded.entries_json`, [
    revision, JSON.stringify(entries),
  ]);
  return readRandomWheel(db);
}
