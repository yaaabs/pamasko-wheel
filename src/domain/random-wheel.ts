import type { GiftPool } from './gifts';

export type RandomPrize = Readonly<{ id: string; amountCentavos: number; enabled: boolean }>;
export type RandomDraw = Readonly<{
  id: string;
  entryId: string;
  amountCentavos: number;
  poolBefore: GiftPool;
  giftIndex: number;
}>;
export type RandomWheelSnapshot = Readonly<{
  entries: readonly RandomPrize[];
  pending: RandomDraw | null;
  revision: number;
}>;
export type RandomWheelCommand =
  | { type: 'spin' }
  | { type: 'resolve'; drawId: string; remove: boolean }
  | { type: 'add'; amountCentavos: number }
  | { type: 'edit'; id: string; amountCentavos: number }
  | { type: 'enable'; id: string; enabled: boolean };

export const defaultRandomPrizes: readonly RandomPrize[] = [50, 100, 200, 300, 500, 1000]
  .map((pesos, index) => ({ id: 'default-' + index, amountCentavos: pesos * 100, enabled: true }));

export const MAX_RANDOM_PRIZES = 50;
// Keeps any 50-entry geometry pool within the shared engine's exact centavo limit.
export const MAX_RANDOM_PESOS = Math.floor(Number.MAX_SAFE_INTEGER / (MAX_RANDOM_PRIZES * 100));

export function randomPrizePool(entries: readonly RandomPrize[]): GiftPool {
  return entries.filter((entry) => entry.enabled).map((entry) => ({
    amountCentavos: entry.amountCentavos, quantity: 1,
  }));
}
