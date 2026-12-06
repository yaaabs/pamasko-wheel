import fc from 'fast-check';

import { randomIndex, UINT32_RANGE } from '../../src/domain/random';

describe('unbiased random index', () => {
  it.each([0, -1, 1.5, NaN, Infinity, 2 ** 32 + 1])(
    'rejects invalid exclusive bound %s before requesting entropy',
    (bound) => {
      const source = jest.fn(() => 0);
      expect(() => randomIndex(bound, source)).toThrow(RangeError);
      expect(source).not.toHaveBeenCalled();
    },
  );

  it('does not request entropy when only one outcome is possible', () => {
    const source = jest.fn(() => 0);
    expect(randomIndex(1, source)).toBe(0);
    expect(source).not.toHaveBeenCalled();
  });

  it('supports the full unsigned 32-bit range without signed conversion', () => {
    expect(randomIndex(UINT32_RANGE, () => 0xffffffff)).toBe(0xffffffff);
  });

  it('rejects the modulo-biased tail and uses the next sample', () => {
    const source = jest.fn().mockReturnValueOnce(0xffffffff).mockReturnValueOnce(2);
    expect(randomIndex(3, source)).toBe(2);
    expect(source).toHaveBeenCalledTimes(2);
  });

  it('accepts the last value below the rejection boundary', () => {
    expect(randomIndex(6, () => 4294967291)).toBe(5);
  });

  it('rejects a value exactly on the rejection boundary', () => {
    const source = jest.fn().mockReturnValueOnce(4294967292).mockReturnValueOnce(4);
    expect(randomIndex(6, source)).toBe(4);
    expect(source).toHaveBeenCalledTimes(2);
  });

  it.each([-1, 0.5, NaN, Infinity, 2 ** 32])(
    'rejects invalid source output %s',
    (sample) => {
      expect(() => randomIndex(2, () => sample)).toThrow(RangeError);
    },
  );

  it('fails after a bounded rejection streak rather than biasing the result', () => {
    const source = jest.fn(() => 0xffffffff);
    expect(() => randomIndex(0x80000001, source)).toThrow(/rejected/i);
    expect(source).toHaveBeenCalledTimes(128);
  });

  it('propagates provider failures', () => {
    const error = new Error('entropy unavailable');
    expect(() => randomIndex(2, () => { throw error; })).toThrow(error);
  });

  it('always stays within generated bounds, including rejected first samples', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2 ** 32 }),
        fc.integer({ min: 0, max: 0xffffffff }),
        (bound, sample) => {
          let first = true;
          const result = randomIndex(bound, () => {
            if (!first) return 0;
            first = false;
            return sample;
          });
          expect(Number.isInteger(result)).toBe(true);
          expect(result).toBeGreaterThanOrEqual(0);
          expect(result).toBeLessThan(bound);
        },
      ),
      { seed: 20261129, numRuns: 1000 },
    );
  });
});
