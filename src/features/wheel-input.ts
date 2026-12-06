import type { SpinLaunch } from './wheel-spin-motion';

export type WheelGrab = {
  id: number;
  startX: number;
  startY: number;
  startTime: number;
  angle: number | null;
  travel: number;
  farthest: number;
  motionTime: number;
  velocity: number;
  origin: number;
};

export const tapMotion: SpinLaunch = { direction: 1, strength: 0.5 };

export function wheelAngle(x: number, y: number, deadRadius: number) {
  'worklet';
  return Math.hypot(x, y) < deadRadius ? null : Math.atan2(y, x);
}

export function moveGrab(grab: WheelGrab, x: number, y: number, now: number, deadRadius: number): WheelGrab {
  'worklet';
  const angle = wheelAngle(x, y, deadRadius);
  const farthest = Math.max(grab.farthest, Math.hypot(x - grab.startX, y - grab.startY));
  if (angle === null || grab.angle === null) {
    return { ...grab, angle, farthest, motionTime: now, velocity: 0 };
  }
  const delta = (angle - grab.angle + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  if (Math.abs(delta) < 0.00001) return { ...grab, farthest };
  const velocity = delta / Math.max(0.008, (now - grab.motionTime) / 1000);
  return { ...grab, angle, farthest, travel: grab.travel + delta, motionTime: now, velocity };
}

export function releaseMotion(grab: WheelGrab, now: number): SpinLaunch | null {
  'worklet';
  if (grab.farthest <= 8 && now - grab.startTime <= 250) return tapMotion;
  const velocity = now - grab.motionTime <= 100 ? grab.velocity : 0;
  const travel = Math.abs(grab.travel);
  if (travel < 0.45 && (travel < 0.20 || Math.abs(velocity) < 4)) return null;
  return {
    direction: Math.sign(Math.abs(velocity) >= 1 ? velocity : grab.travel),
    strength: Math.min(Math.abs(velocity) / 14, 1),
  };
}

