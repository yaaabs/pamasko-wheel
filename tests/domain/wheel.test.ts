import fc from 'fast-check';

import { buildWheelSegments, getWinningRotation, normalizeDegrees } from '../../src/domain/wheel';

describe('wheel geometry', () => {
  it('builds sectors from remaining counts, omitting exhausted amounts', () => {
    const segments = buildWheelSegments([
      { amountCentavos: 50, quantity: 0 },
      { amountCentavos: 100, quantity: 1 },
      { amountCentavos: 200, quantity: 3 },
    ]);
    expect(segments).toEqual([
      { giftIndex: 1, amountCentavos: 100, quantity: 1, probability: 0.25, startDegrees: 0, endDegrees: 90 },
      { giftIndex: 2, amountCentavos: 200, quantity: 3, probability: 0.75, startDegrees: 90, endDegrees: 360 },
    ]);
  });

  it('describes a single full circle and its interior winning angle', () => {
    const pool = [{ amountCentavos: 100, quantity: 1 }];
    expect(buildWheelSegments(pool)[0]).toMatchObject({ probability: 1, startDegrees: 0, endDegrees: 360 });
    expect(getWinningRotation(pool, 0)).toBe(180);
  });

  it('returns no sectors for an exhausted pool and rejects an unavailable winner', () => {
    expect(buildWheelSegments([])).toEqual([]);
    expect(() => getWinningRotation([], 0)).toThrow(RangeError);
    expect(() => getWinningRotation([{ amountCentavos: 100, quantity: 0 }], 0)).toThrow(RangeError);
  });

  it.each([-1, 0.5, NaN, Infinity, 1])('rejects invalid selected index %s', (index) => {
    expect(() => getWinningRotation([{ amountCentavos: 100, quantity: 1 }], index)).toThrow(RangeError);
  });

  it.each([[0, 0], [360, 0], [-360, 0], [725, 5], [-10, 350], [-0, 0], [1e-10, 1e-10], [-Number.MIN_VALUE, 0]])(
    'normalizes %s degrees to %s without returning negative zero or 360',
    (input, output) => { expect(Object.is(normalizeDegrees(input), output)).toBe(true); },
  );

  it.each([NaN, Infinity, -Infinity])('rejects nonfinite angle %s', (angle) => {
    expect(() => normalizeDegrees(angle)).toThrow(RangeError);
  });

  it('keeps the pointer inside extremely small first and last sectors', () => {
    for (const quantities of [[1, 2 ** 32 - 1], [2 ** 32 - 1, 1]]) {
      const pool = quantities.map((quantity, index) => ({ amountCentavos: index + 1, quantity }));
      for (const segment of buildWheelSegments(pool)) {
        const localPointer = normalizeDegrees(-getWinningRotation(pool, segment.giftIndex));
        expect(localPointer).toBeGreaterThan(segment.startDegrees);
        expect(localPointer).toBeLessThan(segment.endDegrees);
      }
    }
  });

  it('covers exactly one turn with proportional, contiguous sectors and matching winners', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 10000 }), { maxLength: 10 }), (counts) => {
      const pool = counts.map((quantity, index) => ({ amountCentavos: index + 1, quantity }));
      const total = counts.reduce((sum, count) => sum + count, 0);
      const segments = buildWheelSegments(pool);
      if (total === 0) { expect(segments).toEqual([]); return; }
      expect(segments[0].startDegrees).toBe(0);
      expect(segments[segments.length - 1].endDegrees).toBe(360);
      segments.forEach((segment, index) => {
        expect(segment.probability).toBeCloseTo(counts[segment.giftIndex] / total, 12);
        expect(segment.endDegrees - segment.startDegrees).toBeCloseTo(segment.probability * 360, 10);
        if (index > 0) expect(segment.startDegrees).toBe(segments[index - 1].endDegrees);
        const pointer = normalizeDegrees(-getWinningRotation(pool, segment.giftIndex));
        expect(pointer).toBeGreaterThan(segment.startDegrees);
        expect(pointer).toBeLessThan(segment.endDegrees);
      });
    }), { seed: 20261129, numRuns: 500 });
  });
});
