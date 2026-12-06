import { inspectGiftPool, type GiftPool } from './gifts';

export const MAX_SESSION_GIFTS = 1000;
export const MAX_SESSION_DENOMINATIONS = 50;

export type SessionConfig = Readonly<{ id: string; gifts: GiftPool; spinsPerTurn: number }>;
export type SessionStatus = 'active' | 'completed' | 'abandoned';
export type SessionPhase = 'ready' | 'awaiting-reveal' | 'turn-complete' | 'completed' | 'abandoned';

export type SessionDraw = Readonly<{
  sessionId: string;
  ordinal: number;
  giftIndex: number;
  amountCentavos: number;
  poolBefore: GiftPool;
  committedAtMs: number;
  revealedAtMs: number | null;
}>;

export type SessionSnapshot = Readonly<{
  id: string;
  mode: 'budgeted';
  status: SessionStatus;
  phase: SessionPhase;
  createdAtMs: number;
  spinsPerTurn: number;
  turnNumber: number;
  completedTurns: number;
  drawCount: number;
  awardedCentavos: number;
  initialPool: GiftPool;
  remainingPool: GiftPool;
  remainingGiftCount: number;
  remainingCentavos: number;
  pendingDraw: SessionDraw | null;
}>;

export function validateSessionId(id: unknown): asserts id is string {
  if (typeof id !== 'string' || id.trim().length === 0 || id.length > 128 ||
      Array.from(id).some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    throw new RangeError('Session ID must be nonblank, at most 128 characters, and contain no control characters.');
  }
}

export function validateInteger(value: unknown, minimum: number, maximum: number, name: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new RangeError(`${name} must be an integer between ${minimum} and ${maximum}.`);
  }
}

export function inspectSessionConfig(input: unknown): SessionConfig {
  if (input === null || typeof input !== 'object' || !('id' in input) || !('gifts' in input)) {
    throw new TypeError('Session needs an ID and gift inventory.');
  }
  const { id, gifts } = input;
  validateSessionId(id);
  if ('mode' in input && input.mode !== 'budgeted') {
    throw new RangeError('Only budgeted sessions are supported.');
  }
  if (!Array.isArray(gifts) || gifts.length > MAX_SESSION_DENOMINATIONS) {
    throw new RangeError(`Session inventory must have at most ${MAX_SESSION_DENOMINATIONS} denominations.`);
  }
  const inventory = inspectGiftPool(gifts);
  validateInteger(inventory.giftCount, 1, MAX_SESSION_GIFTS, 'Session gift count');
  const spinsPerTurn = 'spinsPerTurn' in input && input.spinsPerTurn !== undefined ? input.spinsPerTurn : 1;
  validateInteger(spinsPerTurn, 1, inventory.giftCount, 'Spins per participant');
  return { id, gifts: inventory.gifts, spinsPerTurn };
}
