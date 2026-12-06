import { act, fireEvent, render as renderNative, screen, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren, ReactElement, ReactNode } from 'react';
import { AccessibilityInfo, BackHandler } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { defaultRandomPrizes, randomPrizePool, type RandomWheelSnapshot } from '../src/domain/random-wheel';
import RandomWheel from '../src/features/random-wheel';
import { spinPreferencesStorage } from '../src/storage/spin-preferences';

jest.mock('../src/features/wheel', () => ({
  __esModule: true,
  default: ({ afterWheel, renderStage }: {
    afterWheel?: ReactNode; renderStage?: (face: ReactNode, legend: ReactNode) => ReactNode;
  }) => renderStage ? renderStage(null, null) : afterWheel,
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: ReactNode }) => children,
  GestureHandlerRootView: jest.requireActual('react-native').View,
  usePanGesture: jest.fn(() => ({})),
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useReducedMotion: () => false,
  useSharedValue: (value: number) => ({ value, get: () => value, set: (next: number) => { value = next; } }),
  useAnimatedStyle: (style: () => object) => style(),
  withTiming: (target: number, _: unknown, done?: (finished: boolean) => void) => { done?.(true); return target; },
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (callback: () => void) => callback() }));
jest.mock('expo-audio', () => ({ useAudioPlayer: () => ({ play: jest.fn() }) }));

const ready: RandomWheelSnapshot = { entries: defaultRandomPrizes, pending: null, revision: 0 };
const prize = defaultRandomPrizes[3];
const saved: RandomWheelSnapshot = {
  ...ready,
  revision: 1,
  pending: { id: 'draw-1', entryId: prize.id, amountCentavos: prize.amountCentavos, poolBefore: randomPrizePool(ready.entries), giftIndex: 3 },
};
const props = {
  busy: false, onSpin: jest.fn(), onResolve: jest.fn(), onAdd: jest.fn(), onEdit: jest.fn(),
  onEnable: jest.fn(), onBudgeted: jest.fn(), onHistory: jest.fn(), onReload: jest.fn(),
};
const button = (name: string) => screen.getByRole('button', { name });
const sheetDrag = () => jest.mocked(usePanGesture).mock.lastCall?.[0];

function SafeArea({ children }: PropsWithChildren) {
  return <SafeAreaProvider initialMetrics={{
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  }}>{children}</SafeAreaProvider>;
}

function render(element: ReactElement) {
  return renderNative(element, { wrapper: SafeArea });
}

async function releaseSheet(translationY: number, velocityY: number, canceled = false) {
  const release = sheetDrag()?.onDeactivate as (event: { translationY: number; velocityY: number; canceled: boolean }) => void;
  await act(() => release({ translationY, velocityY, canceled }));
}

it('opens a restored result and handles Back like Keep on wheel', async () => {
  await render(<RandomWheel {...props} snapshot={saved} />);
  expect(screen.getByText('₱300')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull();
  await fireEvent(screen.getByTestId('prize-dialog'), 'requestClose');
  expect(props.onResolve).toHaveBeenCalledTimes(1);
  expect(props.onResolve).toHaveBeenCalledWith(false);
  await screen.rerender(<RandomWheel {...props} snapshot={{ ...ready, revision: 2 }} />);
  await fireEvent.press(button('Spin'));
  expect(props.onSpin).toHaveBeenCalledTimes(1);
});

it('reveals a result recovered from a failed spin response without waiting for a new animation', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValueOnce(false);
  await render(<RandomWheel {...props} snapshot={ready} error="Spin could not be confirmed." />);
  await fireEvent.press(button('Reload wheel'));
  await screen.rerender(<RandomWheel {...props} snapshot={saved} restored />);
  expect(button('Keep on wheel')).toBeOnTheScreen();
  expect(props.onSpin).not.toHaveBeenCalled();
});

it('keeps the Spin button visible and disabled while saving and spinning', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValueOnce(false);
  await render(<RandomWheel {...props} snapshot={ready} />);
  const spin = button('Spin');
  await fireEvent.press(spin);
  await screen.rerender(<RandomWheel {...props} snapshot={ready} busy />);
  expect(button('Updating wheel…')).toBe(spin);
  expect(spin).toBeDisabled();
  expect(screen.getByText('Updating wheel…')).toBeOnTheScreen();
  await screen.rerender(<RandomWheel {...props} snapshot={saved} />);
  expect(button('Spinning…')).toBe(spin);
  expect(spin).toBeDisabled();
  expect(screen.getByText('Spinning…')).toBeOnTheScreen();
  await fireEvent.press(spin);
  expect(props.onSpin).toHaveBeenCalledTimes(1);
});

it('shows the mode choices in a modal and returns focus to Modes after Back', async () => {
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
  await render(<RandomWheel {...props} snapshot={ready} />);
  await fireEvent.press(button('Modes'));
  expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull();
  expect(screen.getByText('Random')).toBeOnTheScreen();
  expect(screen.getByText('Current mode')).toBeOnTheScreen();
  expect(screen.getByText('Set gift quantities for each amount and take turns.')).toBeOnTheScreen();
  const dialog = screen.getByTestId('wheel-modes-dialog');
  await fireEvent(dialog, 'show');
  expect(focus).toHaveBeenCalledTimes(1);
  await fireEvent(dialog, 'requestClose');
  expect(screen.queryByTestId('wheel-modes-dialog')).toBeNull();
  await waitFor(() => expect(focus).toHaveBeenCalledTimes(2));
  await fireEvent.press(button('Modes'));
  await fireEvent.press(button('Budgeted mode'));
  expect(props.onBudgeted).toHaveBeenCalledTimes(1);
  await fireEvent.press(button('Modes'));
  await fireEvent.press(button('Session history'));
  expect(props.onHistory).toHaveBeenCalledTimes(1);
  focus.mockRestore();
});

it('closes modes by the scrim, close button, or a deliberate downward swipe', async () => {
  await render(<RandomWheel {...props} snapshot={ready} />);
  const dialog = () => screen.queryByTestId('wheel-modes-dialog');
  await fireEvent.press(button('Modes'));
  await fireEvent.press(screen.getByTestId('wheel-modes-dialog-scrim'));
  expect(dialog()).toBeNull();
  await fireEvent.press(button('Modes'));
  await fireEvent.press(button('Close wheel modes'));
  expect(dialog()).toBeNull();
  await fireEvent.press(button('Modes'));
  await releaseSheet(20, 100);
  await releaseSheet(-90, -800);
  await releaseSheet(120, 900, true);
  expect(dialog()).toBeOnTheScreen();
  await releaseSheet(24, 800);
  expect(dialog()).toBeNull();
});

it('offers the tour once, guides all three steps, and replays without drawing a prize', async () => {
  let seen: string | null = null;
  const read = jest.spyOn(spinPreferencesStorage, 'getItem').mockImplementation(() => seen);
  const write = jest.spyOn(spinPreferencesStorage, 'setItem').mockImplementation((_key, value) => { seen = value; });
  const back = jest.spyOn(BackHandler, 'addEventListener');
  try {
    const first = await render(<RandomWheel {...props} snapshot={ready} />);
    await fireEvent.press(button('Modes'));
    await fireEvent.press(button('Show me around'));
    expect(screen.getByText('1 of 3')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull();
    await fireEvent.press(button('Next'));
    expect(screen.getByText('2 of 3')).toBeOnTheScreen();
    await fireEvent.press(button('Back'));
    expect(screen.getByText('1 of 3')).toBeOnTheScreen();
    await fireEvent.press(button('Next'));
    await fireEvent.press(button('Next'));
    expect(screen.getByText('Choose a mode')).toBeOnTheScreen();
    await fireEvent.press(button('Done'));
    expect(props.onSpin).not.toHaveBeenCalled();
    expect(props.onAdd).not.toHaveBeenCalled();
    expect(props.onBudgeted).not.toHaveBeenCalled();
    expect(write).toHaveBeenCalledTimes(1);
    await first.unmount();
    await render(<RandomWheel {...props} snapshot={ready} />);
    await fireEvent.press(button('Modes'));
    expect(screen.queryByRole('button', { name: 'Show me around' })).toBeNull();
    await fireEvent.press(button('Close wheel modes'));
    await fireEvent.press(button('How to play'));
    await fireEvent.press(button('Next'));
    await act(() => { expect(back.mock.lastCall?.[1]({ type: 'hardwareBackPress', timeStamp: 0 })).toBe(true); });
    expect(button('Spin')).toBeEnabled();
    expect(props.onSpin).not.toHaveBeenCalled();
  } finally {
    read.mockRestore();
    write.mockRestore();
    back.mockRestore();
  }
});

it('waits for a pending prize before starting a tour requested from Settings', async () => {
  const handled = jest.fn();
  await render(<RandomWheel {...props} snapshot={saved} tutorialRequested onTutorialRequestHandled={handled} />);
  expect(button('Keep on wheel')).toBeOnTheScreen();
  expect(screen.queryByTestId('wheel-tutorial')).toBeNull();
  expect(handled).not.toHaveBeenCalled();
  await screen.rerender(<RandomWheel {...props} snapshot={ready} tutorialRequested onTutorialRequestHandled={handled} />);
  expect(screen.getByText('Spin the wheel')).toBeOnTheScreen();
  expect(handled).toHaveBeenCalledTimes(1);
  await fireEvent.press(button('Skip'));
  expect(screen.queryByTestId('wheel-tutorial')).toBeNull();
  expect(props.onSpin).not.toHaveBeenCalled();
});

it('keeps the tour available after dismissing Modes or backing out, but records Skip', async () => {
  const read = jest.spyOn(spinPreferencesStorage, 'getItem').mockReturnValue(null);
  const write = jest.spyOn(spinPreferencesStorage, 'setItem').mockImplementation(() => {});
  const back = jest.spyOn(BackHandler, 'addEventListener');
  try {
    await render(<RandomWheel {...props} snapshot={ready} />);
    await fireEvent.press(button('Modes'));
    await fireEvent.press(button('Close wheel modes'));
    expect(write).not.toHaveBeenCalled();

    await fireEvent.press(button('Modes'));
    await fireEvent.press(button('Show me around'));
    expect(write).not.toHaveBeenCalled();
    await act(() => { expect(back.mock.lastCall?.[1]({ type: 'hardwareBackPress', timeStamp: 0 })).toBe(true); });
    expect(screen.queryByTestId('wheel-tutorial')).toBeNull();
    expect(write).not.toHaveBeenCalled();

    await fireEvent.press(button('Modes'));
    await fireEvent.press(button('Show me around'));
    await fireEvent.press(button('Skip'));
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith('wheel-tutorial-seen-v1', '1');
    await fireEvent.press(button('Modes'));
    expect(screen.queryByRole('button', { name: 'Show me around' })).toBeNull();
  } finally {
    read.mockRestore();
    write.mockRestore();
    back.mockRestore();
  }
});

it('keeps a prize draft on outside dismissal and blocks closing during a save', async () => {
  await render(<RandomWheel {...props} snapshot={ready} />);
  await fireEvent.press(button('Edit prizes'));
  await fireEvent.press(button('Add prize'));
  const amount = () => screen.getByLabelText('Amount in pesos');
  await fireEvent.changeText(amount(), '750');
  await fireEvent.press(screen.getByTestId('prize-editor-scrim'));
  expect(sheetDrag()?.enabled).toBe(false);
  await releaseSheet(120, 1000);
  expect(amount()).toHaveDisplayValue('750');
  await fireEvent.press(button('Save prize'));
  await screen.rerender(<RandomWheel {...props} snapshot={ready} busy />);
  expect(button('Cancel prize draft')).toBeDisabled();
  await fireEvent(screen.getByTestId('prize-editor'), 'requestClose');
  expect(amount()).toHaveDisplayValue('750');
  await screen.rerender(<RandomWheel {...props} snapshot={ready} />);
  await fireEvent(screen.getByTestId('prize-editor'), 'requestClose');
  expect(screen.queryByLabelText('Amount in pesos')).toBeNull();
  await fireEvent.press(screen.getByTestId('prize-editor-scrim'));
  expect(screen.queryByTestId('prize-editor')).toBeNull();
  expect(props.onAdd).toHaveBeenCalledTimes(1);
});

it('opens an edit draft from the prize amount and keeps removal a separate action', async () => {
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
  await render(<RandomWheel {...props} snapshot={ready} />);
  await fireEvent.press(button('Edit prizes'));
  await fireEvent.press(screen.getByText('₱300'));
  expect(screen.getByLabelText('Amount in pesos')).toHaveDisplayValue('300');
  expect(props.onEnable).not.toHaveBeenCalled();
  await fireEvent.press(button('Cancel'));
  await waitFor(() => expect(focus).toHaveBeenCalledTimes(1));
  expect(button('Edit ₱300')).toBeEnabled();
  await fireEvent.press(button('Remove ₱300'));
  expect(props.onEnable).toHaveBeenCalledWith(prize.id, false);
  focus.mockRestore();
});

it('offers Undo after removal and Restore from the editor after reopening', async () => {
  await render(<RandomWheel {...props} snapshot={saved} />);
  await fireEvent.press(button('Remove prize of ₱300 from wheel'));
  expect(props.onResolve).toHaveBeenCalledWith(true);
  const removed = { ...ready, revision: 2, entries: [{ ...prize, enabled: false }] };
  await screen.rerender(<RandomWheel {...props} snapshot={removed} />);
  expect(button('Spin')).toBeDisabled();
  expect(screen.getByText('₱300 removed')).toBeOnTheScreen();
  await fireEvent.press(button('Undo removal of ₱300'));
  expect(props.onEnable).toHaveBeenCalledWith(prize.id, true);
  await fireEvent.press(button('Edit prizes'));
  await fireEvent.press(button('Done'));
  expect(button('Undo removal of ₱300')).toBeEnabled();
  await fireEvent.press(button('Edit prizes'));
  await fireEvent.press(button('Restore ₱300'));
  expect(props.onEnable).toHaveBeenCalledTimes(2);
  expect(props.onEnable).toHaveBeenLastCalledWith(prize.id, true);
});

it('keeps Undo available after reconciling a failed next spin', async () => {
  await render(<RandomWheel {...props} snapshot={saved} />);
  await fireEvent.press(button('Remove prize of ₱300 from wheel'));
  const removed = { ...ready, revision: 2, entries: ready.entries.map(entry =>
    entry.id === prize.id ? { ...entry, enabled: false } : entry) };
  await screen.rerender(<RandomWheel {...props} snapshot={removed} />);
  await fireEvent.press(button('Spin'));
  await screen.rerender(<RandomWheel {...props} snapshot={removed} error="Spin could not be confirmed." />);
  expect(button('Undo removal of ₱300')).toBeDisabled();
  await fireEvent.press(button('Reload wheel'));
  await screen.rerender(<RandomWheel {...props} snapshot={removed} />);
  await fireEvent.press(button('Undo removal of ₱300'));
  expect(props.onEnable).toHaveBeenCalledWith(prize.id, true);
});

it('validates whole amounts and duplicates and preserves the draft across failed saves', async () => {
  await render(<RandomWheel {...props} snapshot={ready} />);
  await fireEvent.press(button('Edit prizes'));
  await fireEvent.press(button('Add prize'));
  const amount = () => screen.getByLabelText('Amount in pesos');
  await fireEvent.changeText(amount(), '50.50');
  await fireEvent.press(button('Save prize'));
  expect(screen.getByText(/Enter a whole-peso amount/)).toBeOnTheScreen();
  await fireEvent.changeText(amount(), '50');
  await fireEvent.press(button('Save prize'));
  expect(screen.getByText('₱50 already exists. Edit or restore that prize.')).toBeOnTheScreen();
  expect(props.onAdd).not.toHaveBeenCalled();
  await fireEvent.changeText(amount(), '750');
  await fireEvent.press(button('Save prize'));
  expect(props.onAdd).toHaveBeenCalledWith(75000);
  await screen.rerender(<RandomWheel {...props} snapshot={ready} error="Prize could not be saved." />);
  expect(screen.getByText('Prize could not be saved.')).toBeOnTheScreen();
  expect(button('Save prize')).toBeDisabled();
  await fireEvent.press(button('Reload wheel'));
  expect(props.onReload).toHaveBeenCalledTimes(1);
  await screen.rerender(<RandomWheel {...props} snapshot={ready} />);
  expect(amount()).toHaveDisplayValue('750');
  await fireEvent.press(button('Save prize'));
  await screen.rerender(<RandomWheel {...props} snapshot={{ ...ready, revision: 1,
    entries: [...ready.entries, { id: 'new-prize', amountCentavos: 75000, enabled: true }],
  }} />);
  expect(screen.getByText('₱750')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Amount in pesos')).toBeNull();
});
