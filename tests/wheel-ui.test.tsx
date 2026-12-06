import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { GestureStateManager, useManualGesture } from 'react-native-gesture-handler';
import { useAnimatedReaction, useAnimatedStyle, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { G } from 'react-native-svg';
import { scheduleOnUI } from 'react-native-worklets';

import { getWinningRotation } from '../src/domain/wheel';
import Wheel from '../src/features/wheel';
import { useWheelTick } from '../src/ui/wheel-sound';

jest.mock('../src/ui/wheel-sound', () => ({ useWheelTick: jest.fn() }));

jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  GestureStateManager: { activate: jest.fn(), fail: jest.fn(), deactivate: jest.fn() },
  useManualGesture: jest.fn(() => ({})),
}));

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useSharedValue: (initial: unknown) => {
    const { useRef } = jest.requireActual('react');
    const ref = useRef(initial);
    return useRef({ get: () => ref.current, set: (value: unknown) => { ref.current = value; } }).current;
  },
  useAnimatedStyle: jest.fn((style: () => object) => style()),
  useAnimatedReaction: jest.fn(),
  withSpring: jest.fn((target: number) => target),
  withTiming: jest.fn((target: number) => target),
  withSequence: jest.fn((target: number) => target),
  ReduceMotion: { Never: 'never' },
}));

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) => callback(...args),
  scheduleOnUI: jest.fn((callback: (argument: unknown) => void, argument: unknown) => callback(argument)),
}));

const pool = [
  { amountCentavos: 5000, quantity: 100 },
  { amountCentavos: 123400, quantity: 1 },
];
type GestureCallbacks = Record<string, (event: Record<string, unknown>) => void>;
const manual = () => jest.mocked(useManualGesture).mock.lastCall?.[0] as unknown as GestureCallbacks;
const touch = (x: number, y: number, id = 1) => ({ x, y, id });
const down = (x: number, y: number) => {
  const previous = jest.mocked(GestureStateManager.activate).mock.calls.length;
  manual().onTouchesDown({ allTouches: [touch(x, y)], handlerTag: 1 });
  manual().onBegin({ handlerTag: 1 });
  if (jest.mocked(GestureStateManager.activate).mock.calls.length > previous) manual().onActivate({});
};
const move = (x: number, y: number) => manual().onTouchesMove({ allTouches: [touch(x, y)], handlerTag: 1 });
const up = (x: number, y: number) => {
  manual().onTouchesUp({ changedTouches: [touch(x, y)], handlerTag: 1 });
  manual().onFinalize({});
};

it('stages raw DOWN until RNGH begins and only releases an activated gesture', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  try {
    const onSpin = jest.fn();
    await render(<Wheel pool={pool} spinning={false} onSpin={onSpin} />);
    manual().onTouchesDown({ allTouches: [touch(245, 150)], handlerTag: 1 });
    expect(GestureStateManager.activate).not.toHaveBeenCalled();
    manual().onBegin({ handlerTag: 1 });
    expect(GestureStateManager.activate).toHaveBeenCalledWith(1);
    up(245, 150);
    expect(onSpin).not.toHaveBeenCalled();
  } finally {
    platform.restore();
  }
});

it('releases a claimed UIKit grab when the manual recognizer stays in Began', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'ios');
  try {
    const onSpin = jest.fn();
    await render(<Wheel pool={pool} spinning={false} onSpin={onSpin} />);
    manual().onTouchesDown({ allTouches: [touch(245, 150)], handlerTag: 1 });
    manual().onBegin({ handlerTag: 1 });
    expect(GestureStateManager.activate).toHaveBeenCalledWith(1);
    up(245, 150);
    expect(onSpin).toHaveBeenCalledTimes(1);
  } finally {
    platform.restore();
  }
});

it('restores the previous landing and allows a retry when saving fails', async () => {
  const onSpin = jest.fn();
  const landing = getWinningRotation(pool, 1);
  const { rerender } = await render(<Wheel pool={pool} spinning={false} winner={1} onSpin={onSpin} />);
  await rerender(<Wheel pool={pool} spinning={false} onSpin={onSpin} />);
  down(245, 150);
  move(220, 230);
  up(220, 230);
  expect(onSpin).toHaveBeenCalledTimes(1);
  await rerender(<Wheel pool={pool} spinning={false} saving onSpin={onSpin} />);
  await rerender(<Wheel pool={pool} spinning={false} disabled onSpin={onSpin} />);
  expect(jest.mocked(useAnimatedStyle).mock.calls.at(-2)?.[0]()).toMatchObject({ transform: [{ rotate: `${landing}deg` }] });
  await rerender(<Wheel pool={pool} spinning={false} onSpin={onSpin} />);
  down(150, 150);
  up(150, 150);
  expect(onSpin).toHaveBeenCalledTimes(2);
});

it('shows the full amount for a narrow slice and disables gesture input on empty wheels', async () => {
  const { rerender } = await render(<Wheel pool={pool} spinning={false} onSpin={jest.fn()} />);
  expect(screen.getByRole('image', { name: 'Amounts on the wheel: ₱50' })).toBeOnTheScreen();
  expect(screen.getByText('₱1,234')).toBeOnTheScreen();
  await rerender(<Wheel pool={[]} spinning={false} onSpin={jest.fn()} />);
  expect(jest.mocked(useManualGesture).mock.lastCall?.[0]?.enabled).toBe(false);
});

it.each([
  { count: 3, largeIndex: 0 },
  { count: 29, largeIndex: 0 },
  { count: 49, largeIndex: 23 },
])('separates $count narrow markers around the entire circle', async ({ count, largeIndex }) => {
  const mark = jest.spyOn(G.prototype, 'render');
  try {
    const gifts = Array.from({ length: count + 1 }, (_, index) => ({
      amountCentavos: index === largeIndex ? 100 : 1000 * (index + 1),
      quantity: index === largeIndex ? 1000 - count : 1,
    }));
    await render(<Wheel spinning={false} pool={gifts} />);

    const groups = Array.from<G<unknown>>(mark.mock.contexts);
    const angles = groups.filter(({ props }) => {
      const radius = Math.hypot(Number(props.originX) - 150, Number(props.originY) - 150);
      return Math.abs(radius - 157) < 0.001;
    }).map(({ props }) => ((Number(props.rotation) % 360) + 360) % 360).sort((a, b) => a - b);
    expect(angles).toHaveLength(count);
    const gaps = angles.map((angle, index) => (angles[index + 1] ?? angles[0] + 360) - angle);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(7 - 0.00001);
    expect(screen.getByText(`₱${(count + 1) * 10}`)).toBeOnTheScreen();
  } finally {
    mark.mockRestore();
  }
});

it.each(Array.from({ length: 8 }, (_, i) => i))('claims wheel position %i immediately', async (index) => {
  const onSpin = jest.fn();
  await render(<Wheel pool={pool} spinning={false} onSpin={onSpin} />);
  const theta = index * Math.PI / 4;
  const x = 150 + 100 * Math.cos(theta), y = 150 + 100 * Math.sin(theta);
  down(x, y);
  expect(GestureStateManager.activate).toHaveBeenCalledTimes(1);
  expect(onSpin).not.toHaveBeenCalled();
  up(x, y);
  up(x, y);
  expect(onSpin).toHaveBeenCalledTimes(1);
});

it('uses the same recognizer for the hub and wedges while rejecting empty corners', async () => {
  const onSpin = jest.fn();
  await render(<Wheel pool={pool} spinning={false} onSpin={onSpin} />);
  down(1, 1);
  up(1, 1);
  expect(onSpin).not.toHaveBeenCalled();
  expect(GestureStateManager.fail).toHaveBeenCalledTimes(1);
  down(150, 150);
  up(150, 150);
  expect(onSpin).toHaveBeenCalledTimes(1);
});

it('keeps a long hold grabbed without a draw and cancels a second touch', async () => {
  const time = jest.spyOn(Date, 'now').mockReturnValue(100);
  try {
    const onSpin = jest.fn();
    await render(<Wheel pool={pool} spinning={false} onSpin={onSpin} />);
    down(250, 150);
    time.mockReturnValue(500);
    up(250, 150);
    expect(onSpin).not.toHaveBeenCalled();
    down(250, 150);
    time.mockReturnValue(520);
    move(210, 230);
    manual().onTouchesDown({ allTouches: [touch(210, 230), touch(185, 180, 2)], handlerTag: 1 });
    up(210, 230);
    expect(onSpin).not.toHaveBeenCalled();
    expect(GestureStateManager.fail).toHaveBeenCalledTimes(1);
  } finally {
    time.mockRestore();
  }
});

it.each([1, -1])('follows a drag outside the rim and lands on the saved result in direction %d', async (sign) => {
  const time = jest.spyOn(Date, 'now').mockReturnValue(100);
  try {
    const onSpin = jest.fn();
    const { rerender } = await render(<Wheel pool={pool} spinning={false} onSpin={onSpin} />);
    down(245, 150);
    time.mockReturnValue(130);
    move(290, 150 + sign * 77);
    time.mockReturnValue(140);
    up(290, 150 + sign * 77);
    expect(onSpin).toHaveBeenCalledTimes(1);
    expect(withTiming).not.toHaveBeenCalled();
    await rerender(<Wheel pool={pool} spinning winner={1} onSpin={onSpin} />);
    const [angle, options] = jest.mocked(withTiming).mock.lastCall!;
    expect((Number(angle) % 360 + 360) % 360).toBeCloseTo(getWinningRotation(pool, 1));
    expect(Math.sign(Number(angle))).toBe(sign);
    expect(options?.duration).toBe(10000);
  } finally {
    time.mockRestore();
  }
});

it('signals settlement only when the animation reaches the saved winner', async () => {
  const onSettled = jest.fn();
  await render(<Wheel pool={pool} spinning winner={1} onSettled={onSettled} />);
  const [target, , finish] = jest.mocked(withTiming).mock.lastCall!;
  expect(Number(target) % 360).toBeCloseTo(180 / 101);
  expect(onSettled).toHaveBeenCalledTimes(0);
  finish?.(false);
  expect(onSettled).toHaveBeenCalledTimes(0);
  finish?.(true);
  expect(onSettled).toHaveBeenCalledTimes(1);
});

it('uses the current accessibility preference instead of the launch-time Reanimated setting', async () => {
  const { rerender } = await render(<Wheel pool={pool} spinning winner={1} reducedMotion />);
  expect(withTiming).not.toHaveBeenCalled();
  await rerender(<Wheel pool={pool} spinning winner={1} reducedMotion={false} />);
  expect(jest.mocked(withTiming).mock.lastCall?.[1]?.reduceMotion).toBe('never');
});

it('starts the next spin from the prior landing when the wheel is unchanged', async () => {
  const prizes = [5000, 10000, 20000].map(amountCentavos => ({ amountCentavos, quantity: 1 }));
  const firstLanding = getWinningRotation(prizes, 0);
  const secondLanding = getWinningRotation(prizes, 1);
  const { rerender } = await render(<Wheel pool={prizes} spinning={false} winner={0} />);
  await rerender(<Wheel pool={prizes.map(gift => ({ ...gift }))} spinning={false} />);
  await rerender(<Wheel pool={prizes} spinning winner={1} />);
  expect(jest.mocked(withTiming).mock.lastCall?.[0]).toBe(firstLanding + 4320 + 240);
  expect(Number(jest.mocked(withTiming).mock.lastCall?.[0]) % 360).toBe(secondLanding);
});

it('coalesces crossings independently for the pointer and sound through the finish', async () => {
  const tick = jest.fn();
  const time = jest.spyOn(Date, 'now').mockReturnValue(1000);
  jest.mocked(useWheelTick).mockReturnValue(tick);
  try {
    const prizes = [5000, 10000, 20000].map(amountCentavos => ({ amountCentavos, quantity: 1 }));
    await render(<Wheel pool={prizes} spinning winner={0} speed="quick" />);
    expect(jest.mocked(withTiming).mock.lastCall?.[1]?.duration).toBe(2200);
    const [, react] = jest.mocked(useAnimatedReaction).mock.lastCall!;
    react(130, null);
    expect(tick).not.toHaveBeenCalled();
    react(130, 110);
    expect(tick).toHaveBeenLastCalledWith(1000);
    expect(withSequence).toHaveBeenCalledTimes(1);
    time.mockReturnValue(1030);
    react(250, 230);
    expect(tick).toHaveBeenCalledTimes(1);
    time.mockReturnValue(1060);
    react(370, 350);
    expect(tick).toHaveBeenLastCalledWith(1060);
    expect(withSequence).toHaveBeenCalledTimes(1);
    time.mockReturnValue(1120);
    react(490, 470);
    expect(tick).toHaveBeenLastCalledWith(1120);
    expect(withSequence).toHaveBeenCalledTimes(2);
  } finally {
    time.mockRestore();
    jest.mocked(useWheelTick).mockReset();
  }
});

it('returns short drags to the last landing and resets it when eligible prizes change', async () => {
  const prizes = [5000, 10000, 20000].map(amountCentavos => ({ amountCentavos, quantity: 1 }));
  const landing = getWinningRotation(prizes, 2);
  const onSpin = jest.fn();
  const { rerender } = await render(<Wheel pool={prizes} spinning={false} winner={2} onSpin={onSpin} />);
  await rerender(<Wheel pool={prizes} spinning={false} onSpin={onSpin} />);
  const cancelDrag = () => {
    down(150, 50);
    move(168, 52);
    manual().onTouchesCancel({ handlerTag: 1 });
    manual().onFinalize({});
  };
  cancelDrag();
  expect(jest.mocked(withSpring).mock.lastCall?.[0]).toBe(landing);
  await rerender(<Wheel pool={prizes.slice(0, 2)} spinning={false} disabled onSpin={onSpin} />);
  expect(jest.mocked(scheduleOnUI).mock.lastCall?.[1]).toBe(true);
  await rerender(<Wheel pool={prizes.slice(0, 2)} spinning={false} onSpin={onSpin} />);
  cancelDrag();
  expect(jest.mocked(withSpring).mock.lastCall?.[0]).toBe(0);
  expect(onSpin).not.toHaveBeenCalled();
});
