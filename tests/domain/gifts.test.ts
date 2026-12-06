import fc from 'fast-check';

import { drawGift, inspectGiftPool, type GiftPool } from '../../src/domain/gifts';

const samplePool: GiftPool = [
  { amountCentavos: 5000, quantity: 8 },
  { amountCentavos: 10000, quantity: 6 },
  { amountCentavos: 20000, quantity: 3 },
  { amountCentavos: 50000, quantity: 2 },
  { amountCentavos: 100000, quantity: 1 },
];

describe('finite gift inventory', () => {
  it('awards the sample 20 gifts worth exactly 360,000 centavos and rejects draw 21', () => {
    let pool = samplePool;
    const awards: number[] = [];
    expect(inspectGiftPool(pool)).toMatchObject({ giftCount: 20, totalCentavos: 360000 });

    for (let draw = 0; draw < 20; draw += 1) {
      const result = drawGift(pool, () => 0);
      awards.push(result.amountCentavos);
      pool = result.remainingPool;
    }

    expect(awards).toHaveLength(20);
    expect(awards.reduce((total, amount) => total + amount, 0)).toBe(360000);
    for (const gift of samplePool) {
      expect(awards.filter((amount) => amount === gift.amountCentavos)).toHaveLength(gift.quantity);
    }
    expect(inspectGiftPool(pool)).toMatchObject({ giftCount: 0, totalCentavos: 0 });
    const source = jest.fn(() => 0);
    expect(() => drawGift(pool, source)).toThrow(/exhausted/i);
    expect(source).not.toHaveBeenCalled();
  });

  it('maps every ticket by remaining quantity and skips zero-count entries', () => {
    const pool = [
      { amountCentavos: 50, quantity: 0 },
      { amountCentavos: 100, quantity: 2 },
      { amountCentavos: 200, quantity: 1 },
      { amountCentavos: 500, quantity: 3 },
    ];
    const winners = Array.from({ length: 6 }, (_, ticket) => drawGift(pool, () => ticket));
    expect(winners.map((winner) => winner.giftIndex)).toEqual([1, 1, 2, 3, 3, 3]);
    expect(winners.map((winner) => winner.amountCentavos)).toEqual([100, 100, 200, 500, 500, 500]);
  });

  it('supports one gift without requesting entropy or mutating frozen input', () => {
    const pool = Object.freeze([Object.freeze({ amountCentavos: 1, quantity: 1 })]);
    const source = jest.fn(() => 0);
    const result = drawGift(pool, source);
    expect(result).toMatchObject({ amountCentavos: 1, giftIndex: 0, remainingPool: [{ amountCentavos: 1, quantity: 0 }] });
    expect(pool[0].quantity).toBe(1);
    expect(source).not.toHaveBeenCalled();
  });

  it('snapshots values before asking the random provider for a sample', () => {
    const pool = [{ amountCentavos: 100, quantity: 2 }];
    const result = drawGift(pool, () => {
      pool[0].quantity = 0;
      pool[0].amountCentavos = 999;
      return 0;
    });
    expect(result.amountCentavos).toBe(100);
    expect(result.remainingPool).toEqual([{ amountCentavos: 100, quantity: 1 }]);
  });

  it('copies validated entries so caller mutation cannot alter a prepared snapshot', () => {
    const pool = [{ amountCentavos: 125, quantity: 2 }];
    const inspected = inspectGiftPool(pool);
    pool[0].quantity = 99;
    expect(inspected.gifts).toEqual([{ amountCentavos: 125, quantity: 2 }]);
    expect(inspected.totalCentavos).toBe(250);
  });

  it('summarizes empty and depleted pools but rejects drawing them', () => {
    expect(inspectGiftPool([])).toMatchObject({ giftCount: 0, totalCentavos: 0 });
    expect(() => drawGift([], () => 0)).toThrow(/exhausted/i);
    expect(() => drawGift([{ amountCentavos: 1, quantity: 0 }], () => 0)).toThrow(/exhausted/i);
  });

  it.each([null, {}, 'gifts', [null], [{}], [{ amountCentavos: 1 }]])(
    'rejects malformed inventory %j',
    (pool) => { expect(() => inspectGiftPool(pool)).toThrow(TypeError); },
  );

  it.each([0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '100']) (
    'rejects invalid centavo amount %s',
    (amountCentavos) => {
      expect(() => inspectGiftPool([{ amountCentavos, quantity: 1 }])).toThrow(RangeError);
    },
  );

  it.each([-1, 0.5, NaN, Infinity, 2 ** 32 + 1, '2'])(
    'rejects invalid quantity %s',
    (quantity) => {
      expect(() => inspectGiftPool([{ amountCentavos: 1, quantity }])).toThrow(RangeError);
    },
  );

  it('rejects duplicate denominations, including depleted duplicates', () => {
    expect(() => inspectGiftPool([
      { amountCentavos: 100, quantity: 1 },
      { amountCentavos: 100, quantity: 0 },
    ])).toThrow(/duplicate/i);
  });

  it('rejects unsafe subtotals, combined budgets, and combined ticket counts', () => {
    expect(() => inspectGiftPool([{ amountCentavos: Number.MAX_SAFE_INTEGER, quantity: 2 }])).toThrow(RangeError);
    expect(() => inspectGiftPool([
      { amountCentavos: Number.MAX_SAFE_INTEGER, quantity: 1 },
      { amountCentavos: 1, quantity: 1 },
    ])).toThrow(RangeError);
    expect(() => inspectGiftPool([
      { amountCentavos: 1, quantity: 2 ** 32 },
      { amountCentavos: 2, quantity: 1 },
    ])).toThrow(RangeError);
  });

  it('accepts exact arithmetic boundaries without expanding the ticket pool', () => {
    expect(inspectGiftPool([{ amountCentavos: Number.MAX_SAFE_INTEGER, quantity: 1 }]).totalCentavos).toBe(Number.MAX_SAFE_INTEGER);
    const result = drawGift([{ amountCentavos: 1, quantity: 2 ** 32 }], () => 0xffffffff);
    expect(result.remainingPool).toEqual([{ amountCentavos: 1, quantity: 2 ** 32 - 1 }]);
  });

  it('leaves input unchanged when entropy fails or is invalid', () => {
    const original = JSON.stringify(samplePool);
    expect(() => drawGift(samplePool, () => { throw new Error('no entropy'); })).toThrow('no entropy');
    expect(() => drawGift(samplePool, () => -1)).toThrow(RangeError);
    expect(JSON.stringify(samplePool)).toBe(original);
  });

  it('preserves exact counts and value through generated complete sessions', () => {
    const pools = fc.uniqueArray(
      fc.record({ amountCentavos: fc.integer({ min: 1, max: 1000000 }), quantity: fc.integer({ min: 0, max: 7 }) }),
      { selector: (gift) => gift.amountCentavos, maxLength: 8 },
    );
    fc.assert(fc.property(pools, fc.array(fc.nat(), { minLength: 1, maxLength: 20 }), (initial, order) => {
      let pool: GiftPool = initial;
      const expected = inspectGiftPool(initial);
      const awarded = new Map<number, number>();
      let total = 0;
      for (let draw = 0; draw < expected.giftCount; draw += 1) {
        const before = inspectGiftPool(pool);
        const result = drawGift(pool, () => order[draw % order.length] % before.giftCount);
        const after = inspectGiftPool(result.remainingPool);
        expect(after.giftCount).toBe(before.giftCount - 1);
        expect(after.totalCentavos).toBe(before.totalCentavos - result.amountCentavos);
        expect(result.remainingPool.every((gift) => gift.quantity >= 0)).toBe(true);
        total += result.amountCentavos;
        awarded.set(result.amountCentavos, (awarded.get(result.amountCentavos) ?? 0) + 1);
        pool = result.remainingPool;
      }
      expect(total).toBe(expected.totalCentavos);
      for (const gift of initial) expect(awarded.get(gift.amountCentavos) ?? 0).toBe(gift.quantity);
      expect(() => drawGift(pool, () => 0)).toThrow(/exhausted/i);
    }), { seed: 20261129, numRuns: 500 });
  });
});
