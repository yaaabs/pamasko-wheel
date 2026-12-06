import { moveGrab, releaseMotion, type WheelGrab } from '../src/features/wheel-input';

const initial: WheelGrab = {
  id: 0, startX: -100, startY: 1, startTime: 0, angle: Math.atan2(1, -100),
  travel: 0, farthest: 0, motionTime: 0, velocity: 0, origin: 10,
};

it('unwraps the seam and rebases inside the hub before tracking again', () => {
  const seam = moveGrab(initial, -100, -1, 20, 24);
  expect(seam.travel).toBeCloseTo(0.02);
  const hub = moveGrab(seam, 0, 0, 30, 24);
  const rebased = moveGrab(hub, 100, 0, 50, 24);
  expect(rebased.travel).toBe(hub.travel);
  expect(moveGrab(rebased, 0, 100, 70, 24).travel).toBeCloseTo(hub.travel + Math.PI / 2);
});

it('uses time, maximum displacement, travel and fresh release speed', () => {
  expect(releaseMotion(initial, 249)).toEqual({ direction: 1, strength: 0.5 });
  expect(releaseMotion(initial, 251)).toBeNull();
  const slow = { ...initial, farthest: 21, travel: -0.5, motionTime: 50, velocity: -0.5 };
  expect(releaseMotion(slow, 200)).toEqual({ direction: -1, strength: 0 });
  const flick = { ...slow, travel: -0.21, velocity: -18 };
  expect(releaseMotion(flick, 70)).toEqual({ direction: -1, strength: 1 });
  expect(releaseMotion(flick, 200)).toBeNull();
  expect(releaseMotion({ ...flick, travel: -0.10 }, 70)).toBeNull();
});
