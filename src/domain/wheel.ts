import { inspectGiftPool } from './gifts';

export type WheelSegment = Readonly<{
  giftIndex: number;
  amountCentavos: number;
  quantity: number;
  probability: number;
  startDegrees: number;
  endDegrees: number;
}>;

/** Clockwise sectors from 12 o'clock, built from the pre-draw inventory. */
export function buildWheelSegments(input: unknown): readonly WheelSegment[] {
  const { gifts, giftCount } = inspectGiftPool(input);
  const segments: WheelSegment[] = [];
  let cumulative = 0;

  gifts.forEach((gift, giftIndex) => {
    if (gift.quantity === 0) return;
    const startDegrees = (cumulative / giftCount) * 360;
    cumulative += gift.quantity;
    segments.push({
      giftIndex,
      amountCentavos: gift.amountCentavos,
      quantity: gift.quantity,
      probability: gift.quantity / giftCount,
      startDegrees,
      endDegrees: (cumulative / giftCount) * 360,
    });
  });

  return segments;
}

/** Normalize finite degrees to [0, 360), preserving tiny positive angles. */
export function normalizeDegrees(degrees: number): number {
  if (!Number.isFinite(degrees)) throw new RangeError('Angle must be finite.');
  const remainder = degrees % 360;
  if (remainder === 0) return 0;
  const normalized = remainder < 0 ? remainder + 360 : remainder;
  return normalized === 360 ? 0 : normalized;
}

/** Normalized clockwise wheel rotation placing the selected midpoint at a fixed top pointer. */
export function getWinningRotation(input: unknown, giftIndex: number): number {
  if (!Number.isSafeInteger(giftIndex) || giftIndex < 0) {
    throw new RangeError('Selected gift index must be a nonnegative integer.');
  }
  const segment = buildWheelSegments(input).find((entry) => entry.giftIndex === giftIndex);
  if (!segment) throw new RangeError('Selected gift is not available on this wheel.');

  const midpoint = segment.startDegrees + (segment.endDegrees - segment.startDegrees) / 2;
  return normalizeDegrees(-midpoint);
}
