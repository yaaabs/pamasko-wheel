import { randomIndex, UINT32_RANGE, type Uint32Source } from './random';

export type Gift = Readonly<{ amountCentavos: number; quantity: number }>;
export type GiftPool = readonly Gift[];

export type GiftPoolInspection = Readonly<{
  gifts: GiftPool;
  giftCount: number;
  totalCentavos: number;
}>;

export type GiftDraw = Readonly<{
  giftIndex: number;
  amountCentavos: number;
  remainingPool: GiftPool;
}>;

/** Validate untrusted inventory and return an independent snapshot and exact totals. */
export function inspectGiftPool(input: unknown): GiftPoolInspection {
  if (!Array.isArray(input)) throw new TypeError('Gift pool must be an array.');

  const entries: readonly unknown[] = input;
  const gifts: Gift[] = [];
  const amounts = new Set<number>();
  let giftCount = 0;
  let totalCentavos = 0;

  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object' || !('amountCentavos' in entry) || !('quantity' in entry)) {
      throw new TypeError('Each gift needs an amount in centavos and a quantity.');
    }
    const { amountCentavos, quantity } = entry;
    if (typeof amountCentavos !== 'number' || !Number.isSafeInteger(amountCentavos) || amountCentavos <= 0) {
      throw new RangeError('Gift amounts must be positive safe-integer centavos.');
    }
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0 || quantity > UINT32_RANGE) {
      throw new RangeError('Gift quantities must be integers between 0 and 2^32.');
    }
    if (amounts.has(amountCentavos)) throw new RangeError('Duplicate gift amounts are not allowed.');

    const subtotal = amountCentavos * quantity;
    giftCount += quantity;
    totalCentavos += subtotal;
    if (giftCount > UINT32_RANGE) throw new RangeError('Total gift count cannot exceed 2^32.');
    if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(totalCentavos)) {
      throw new RangeError('Gift budget exceeds exact safe-integer centavo arithmetic.');
    }

    amounts.add(amountCentavos);
    gifts.push({ amountCentavos, quantity });
  }

  return { gifts, giftCount, totalCentavos };
}

/** Propose one draw without replacement. The caller must persist it before reveal. */
export function drawGift(input: unknown, nextUint32: Uint32Source): GiftDraw {
  const { gifts, giftCount } = inspectGiftPool(input);
  if (giftCount === 0) throw new RangeError('Cannot draw from an exhausted gift pool.');

  let ticket = randomIndex(giftCount, nextUint32);
  for (let giftIndex = 0; giftIndex < gifts.length; giftIndex += 1) {
    const gift = gifts[giftIndex];
    if (ticket < gift.quantity) {
      // Update only this private snapshot; never mutate or alias caller-owned entries.
      const remainingPool = gifts.map((entry, index) => ({
        amountCentavos: entry.amountCentavos,
        quantity: entry.quantity - (index === giftIndex ? 1 : 0),
      }));
      return { giftIndex, amountCentavos: gift.amountCentavos, remainingPool };
    }
    ticket -= gift.quantity;
  }

  throw new Error('Gift inventory does not contain the selected ticket.');
}
