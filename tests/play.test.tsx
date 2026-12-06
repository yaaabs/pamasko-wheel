import { act, fireEvent, render as renderNative, screen, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren, ReactElement, ReactNode } from 'react';

import { AccessibilityInfo, AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { SessionSnapshot } from '../src/domain/session';
import Play from '../src/features/play';
import Wheel from '../src/features/wheel';

jest.mock('expo-audio', () => ({ useAudioPlayer: jest.fn() }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn(), usePreventRemove: jest.fn() }));
jest.mock('../src/features/wheel', () => ({
  __esModule: true,
  default: jest.fn(({ renderStage }: { renderStage?: (face: ReactNode, legend: ReactNode) => ReactNode }) => renderStage?.(null, null) ?? null),
  sliceColors: ['#123d32'],
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useSharedValue: (value: number) => ({ get: () => value, set: jest.fn() }),
  useAnimatedStyle: (style: () => object) => style(),
  withTiming: (target: number) => target,
  ReduceMotion: { System: 'system' },
  Easing: { linear: (time: number) => time },
  cancelAnimation: jest.fn(),
}));
const pool = [{ amountCentavos: 5000, quantity: 2 }, { amountCentavos: 10000, quantity: 1 }];
const ready: SessionSnapshot = {
  id: 'holiday', mode: 'budgeted', status: 'active', phase: 'ready', createdAtMs: 1,
  spinsPerTurn: 1, turnNumber: 1, completedTurns: 0, drawCount: 0, awardedCentavos: 0,
  initialPool: pool, remainingPool: pool, remainingGiftCount: 3, remainingCentavos: 20000, pendingDraw: null,
};
const props = {
  busy: false, onSpin: jest.fn(), onReveal: jest.fn(), onEnd: jest.fn(), onNext: jest.fn(), onHome: jest.fn(), onBack: jest.fn(),
};
const button = (name: string) => screen.getByRole('button', { name });

function SafeArea({ children }: PropsWithChildren) {
  return <SafeAreaProvider initialMetrics={{
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  }}>{children}</SafeAreaProvider>;
}

function render(element: ReactElement) {
  return renderNative(element, { wrapper: SafeArea });
}

it('shows odds from the remaining counts and requires confirmation to end', async () => {
  await render(<Play {...props} session={ready} />);
  await fireEvent.press(button('View gift odds'));
  expect(screen.getByText('₱50 · 2 of 3 (66.7%)')).toBeOnTheScreen();
  await fireEvent.press(button('End session'));
  await fireEvent.press(button('Keep playing'));
  expect(props.onEnd).not.toHaveBeenCalled();
  await fireEvent.press(button('End session'));
  await fireEvent.press(button('End session now'));
  expect(props.onEnd).toHaveBeenCalledTimes(1);
});

it('focuses the end confirmation, its trigger after cancel, and the saved summary after ending', async () => {
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
  try {
    await render(<Play {...props} session={ready} />);
    await fireEvent.press(button('End session'));
    const heading = screen.getByRole('header', { name: 'End this session?' });
    await waitFor(() => expect(focus).toHaveBeenLastCalledWith(expect.objectContaining({ props: heading.props }), 'focus'));
    await fireEvent.press(button('Keep playing'));
    const end = button('End session');
    await waitFor(() => expect(focus).toHaveBeenLastCalledWith(expect.objectContaining({ props: end.props }), 'focus'));
    await fireEvent.press(end);
    await fireEvent.press(button('End session now'));
    await screen.rerender(<Play {...props} session={{ ...ready, status: 'abandoned', phase: 'abandoned' }} />);
    const summary = screen.getByRole('header', { name: 'Session ended early' });
    await waitFor(() => expect(focus).toHaveBeenLastCalledWith(expect.objectContaining({ props: summary.props }), 'focus'));
  } finally {
    focus.mockRestore();
  }
});

it('opens a restored result immediately and requires explicit acknowledgement', async () => {
  const saved: SessionSnapshot = {
    ...ready, phase: 'awaiting-reveal', drawCount: 1, remainingGiftCount: 2, remainingCentavos: 10000,
    awardedCentavos: 10000, remainingPool: [pool[0], { ...pool[1], quantity: 0 }],
    pendingDraw: { sessionId: ready.id, ordinal: 1, poolBefore: pool, giftIndex: 1, amountCentavos: 10000, committedAtMs: 2, revealedAtMs: null },
  };
  await render(<Play {...props} session={saved} />);
  expect(screen.getByText('Your pamasko!')).toBeOnTheScreen();
  expect(screen.getByText('₱100')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'End session' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Spin for the next gift' })).toBeNull();
  expect(props.onReveal).not.toHaveBeenCalled();
  await fireEvent.press(button('Continue'));
  expect(props.onReveal).toHaveBeenCalledTimes(1);
  expect(props.onSpin).not.toHaveBeenCalled();
});

it('shows a full-turn handoff and reconciles undistributed gifts', async () => {
  const turn: SessionSnapshot = {
    ...ready, phase: 'turn-complete', drawCount: 1, completedTurns: 1, awardedCentavos: 5000,
    remainingPool: [{ ...pool[0], quantity: 1 }, pool[1]], remainingGiftCount: 2, remainingCentavos: 15000,
  };
  await render(<Play {...props} session={turn} />);
  await fireEvent.press(button('Start turn 2'));
  expect(props.onNext).toHaveBeenCalledTimes(1);
  await screen.rerender(<Play {...props} session={{
    ...ready, spinsPerTurn: 2, completedTurns: 1, drawCount: 2, status: 'completed', phase: 'completed', awardedCentavos: 15000,
    remainingGiftCount: 1, remainingCentavos: 5000, remainingPool: [{ ...pool[0], quantity: 1 }, { ...pool[1], quantity: 0 }],
  }} />);
  expect(screen.getByText('₱150')).toBeOnTheScreen();
  expect(screen.getByText('1 gift left · ₱50')).toBeOnTheScreen();
  expect(screen.getByText('₱50 × 1')).toBeOnTheScreen();
});
it.each(['completion', 'reduce motion', 'fallback', 'background'])('reveals only a committed draw on %s', async (finish) => {
  jest.useFakeTimers();
  const preference = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const subscription = jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  const appStateSubscription = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  try {
    await render(<Play {...props} session={ready} />);
    await fireEvent.press(button('Spin for the next gift'));
    expect(props.onSpin).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Spinning…')).toBeNull();
    await screen.rerender(<Play {...props} busy session={ready} />);
    expect(button('Saving…')).toBeDisabled();
    await screen.rerender(<Play {...props} session={{
      ...ready, phase: 'awaiting-reveal', drawCount: 1, remainingGiftCount: 2, remainingCentavos: 15000,
      remainingPool: [{ ...pool[0], quantity: 1 }, pool[1]], awardedCentavos: 5000,
      pendingDraw: { sessionId: ready.id, ordinal: 1, poolBefore: pool, giftIndex: 0, amountCentavos: 5000, committedAtMs: 2, revealedAtMs: null },
    }} />);
    expect(screen.getByText('Spinning…')).toBeOnTheScreen();
    if (finish === 'fallback') {
      await act(async () => { jest.advanceTimersByTime(10399); });
      expect(screen.getByText('Spinning…')).toBeOnTheScreen();
    }
    await act(async () => {
      if (finish === 'reduce motion') {
        const listener = subscription.mock.calls.find(([event]) => event === 'reduceMotionChanged')?.[1];
        expect(listener).toBeDefined();
        listener?.(true);
      } else if (finish === 'completion') {
        jest.mocked(Wheel).mock.lastCall?.[0].onSettled?.();
      } else if (finish === 'background') {
        const listener = appStateSubscription.mock.lastCall?.[1];
        expect(listener).toBeDefined();
        listener?.('background');
      } else {
        jest.advanceTimersByTime(1);
      }
    });
    expect(button('Continue')).toBeOnTheScreen();
    expect(props.onReveal).not.toHaveBeenCalled();
    expect(props.onSpin).toHaveBeenCalledTimes(1);
  } finally {
    preference.mockRestore();
    subscription.mockRestore();
    appStateSubscription.mockRestore();
    jest.useRealTimers();
  }
});

