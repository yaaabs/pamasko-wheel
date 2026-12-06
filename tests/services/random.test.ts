import { getRandomValues } from 'expo-crypto';

import { secureRandomUint32 } from '../../src/services/random';

jest.mock('expo-crypto', () => ({ getRandomValues: jest.fn() }));

const mockRandomValues = jest.mocked(getRandomValues);

it('reads a full unsigned 32-bit value through Expo Crypto', () => {
  mockRandomValues.mockImplementation((buffer) => {
    expect(buffer).toBeInstanceOf(Uint32Array);
    expect(buffer.length).toBe(1);
    buffer[0] = 0xffffffff;
    return buffer;
  });
  expect(secureRandomUint32()).toBe(0xffffffff);
  expect(mockRandomValues).toHaveBeenCalledTimes(1);
});

it('propagates crypto failure without generating a fallback value', () => {
  mockRandomValues.mockImplementation(() => { throw new Error('crypto unavailable'); });
  expect(() => secureRandomUint32()).toThrow('crypto unavailable');
});
