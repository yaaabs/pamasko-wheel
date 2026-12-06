export const UINT32_RANGE = 2 ** 32;

export type Uint32Source = () => number;

/** Uniform index in [0, upperExclusive), assuming a uniform uint32 source. */
export function randomIndex(upperExclusive: number, nextUint32: Uint32Source): number {
  if (!Number.isSafeInteger(upperExclusive) || upperExclusive < 1 || upperExclusive > UINT32_RANGE) {
    throw new RangeError('Random bound must be an integer between 1 and 2^32.');
  }
  if (upperExclusive === 1) return 0;

  // Only accept complete groups of outcomes; modulo alone favors some outcomes.
  const acceptedRange = Math.floor(UINT32_RANGE / upperExclusive) * upperExclusive;
  for (let attempt = 0; attempt < 128; attempt += 1) {
    const sample = nextUint32();
    if (!Number.isInteger(sample) || sample < 0 || sample >= UINT32_RANGE) {
      throw new RangeError('Random source must return an unsigned 32-bit integer.');
    }
    if (sample < acceptedRange) return sample % upperExclusive;
  }

  throw new Error('Random source rejected 128 consecutive samples.');
}
