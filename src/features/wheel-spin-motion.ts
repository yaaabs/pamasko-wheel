export const spinDurationMs = { showtime: 10000, classic: 4500, quick: 2200 } as const;
export type SpinSpeed = keyof typeof spinDurationMs;
export type SpinLaunch = { direction: number; strength: number };
export const defaultSpinSpeed: SpinSpeed = 'showtime';

export function getSpinTarget(start: number, landing: number, speed: SpinSpeed, launch: SpinLaunch) {
  'worklet';
  const { direction, strength } = launch;
  const turns = speed === 'showtime' ? 10 + Math.round(4 * strength)
    : speed === 'classic' ? 4 + Math.round(2 * strength)
    : 2 + Math.round(strength);
  const distance = ((direction * (landing - start)) % 360 + 360) % 360;
  return start + direction * (turns * 360 + distance);
}

export function spinEasing(progress: number, speed: SpinSpeed) {
  'worklet';
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;
  const accelerationEnd = 0.12;
  const coastEnd = 0.30;
  const rampArea = accelerationEnd / 2;
  const coastArea = coastEnd - accelerationEnd;
  const slowdown = 1 - coastEnd;
  const tailPower = speed === 'showtime' ? 3 : 2;
  const totalArea = rampArea + coastArea + slowdown / tailPower;
  if (progress < accelerationEnd) return progress * progress / (2 * accelerationEnd * totalArea);
  if (progress < coastEnd) return (progress - rampArea) / totalArea;
  const remaining = (1 - progress) / slowdown;
  return 1 - slowdown * Math.pow(remaining, tailPower) / (tailPower * totalArea);
}

export function crossedWheelBoundary(boundaries: readonly number[], previous: number, current: number) {
  'worklet';
  if (boundaries.length <= 1 || current === previous) return false;
  const cycle = current > previous ? Math.floor : Math.ceil;
  for (const boundary of boundaries) {
    // Include the arriving frame and exclude the departing frame at an exact boundary.
    if (cycle((previous + boundary) / 360) !== cycle((current + boundary) / 360)) return true;
  }
  return false;
}
