import { getRandomValues } from 'expo-crypto';

/** No weak fallback: unavailable native/web crypto must fail the draw. */
export function secureRandomUint32(): number {
  return getRandomValues(new Uint32Array(1))[0];
}
