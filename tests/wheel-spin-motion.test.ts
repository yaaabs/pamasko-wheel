import { buildWheelSegments, getWinningRotation, normalizeDegrees } from '../src/domain/wheel';
import { crossedWheelBoundary, getSpinTarget, spinDurationMs, spinEasing } from '../src/features/wheel-spin-motion';

const speeds = ['showtime', 'classic', 'quick'] as const;

it.each(speeds)('%s starts and ends at rest, builds to a coast and decelerates continuously', (profile) => {
  const easing = (progress: number) => spinEasing(progress, profile);
  const speed = (t: number) => (easing(t + 0.0001) - easing(t - 0.0001)) / 0.0002;
  expect(easing(-1)).toBe(0);
  expect(easing(2)).toBe(1);
  expect(speed(0)).toBeCloseTo(0, 3);
  expect(speed(1)).toBeCloseTo(0, 3);
  expect(speed(0.04)).toBeLessThan(speed(0.10));
  expect(speed(0.15)).toBeCloseTo(speed(0.25), 4);
  expect(speed(0.5)).toBeGreaterThan(speed(0.85));
  for (let i = 1; i <= 1000; i++) expect(easing(i / 1000)).toBeGreaterThan(easing((i - 1) / 1000));
});

it('uses the configured turns in either direction from the grabbed angle', () => {
  expect(getSpinTarget(1000, 80, 'classic', { direction: 1, strength: 1 })).toBe(3320);
  expect(getSpinTarget(-20, 80, 'quick', { direction: -1, strength: 1 })).toBe(-1360);
  expect(getSpinTarget(80, 80, 'classic', { direction: -1, strength: 0 })).toBe(-1360);
  expect(getSpinTarget(80, 80, 'showtime', { direction: 1, strength: 0 })).toBe(3680);
  expect(getSpinTarget(80, 80, 'showtime', { direction: -1, strength: 1 })).toBe(-4960);
  expect(spinDurationMs).toEqual({ showtime: 10000, classic: 4500, quick: 2200 });
  expect(1 - spinEasing(0.9, 'showtime')).toBeLessThan(1 - spinEasing(0.9, 'classic'));
});

it('detects actual weighted boundaries, including the seam and skipped frames', () => {
  const boundaries = [0, 36, 300];
  expect(crossedWheelBoundary(boundaries, 59, 60)).toBe(true);
  expect(crossedWheelBoundary(boundaries, 60, 61)).toBe(false);
  expect(crossedWheelBoundary(boundaries, 61, 60)).toBe(true);
  expect(crossedWheelBoundary(boundaries, 60, 59)).toBe(false);
  expect(crossedWheelBoundary(boundaries, -2, 0)).toBe(true);
  expect(crossedWheelBoundary(boundaries, 90, 330)).toBe(true);
  expect(crossedWheelBoundary(boundaries, 330, 90)).toBe(true);
  expect(crossedWheelBoundary(boundaries, 120, 130)).toBe(false);
  expect(crossedWheelBoundary([0], 359, 361)).toBe(false);
});

it.each([1, -1])('settles in every saved segment on consecutive spins in direction %d', (direction) => {
  const prizes = [190, 1, 0, 2, 7].map((quantity, index) => ({ amountCentavos: (index + 1) * 5000, quantity }));
  let start = 280;
  for (const speed of speeds) {
    for (const { giftIndex, startDegrees, endDegrees } of buildWheelSegments(prizes)) {
      const landing = getWinningRotation(prizes, giftIndex);
      start = getSpinTarget(start, landing, speed, { direction, strength: 1 });
      const point = normalizeDegrees(-start);
      expect(point).toBeGreaterThan(startDegrees);
      expect(point).toBeLessThan(endDegrees);
    }
  }
});
