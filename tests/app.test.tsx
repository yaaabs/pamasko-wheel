import Layout from '../src/app/_layout';
import Home from '../src/app/index';
import Setup from '../src/app/setup';
import Session from '../src/app/session';
import History from '../src/app/history';
import Settings from '../src/app/settings';
import Feedback from '../src/app/feedback';
import { openSessionStore } from '../src/storage/open-session-store';
import { createSessionStore } from '../src/storage/session-store';
import { translate } from '../src/ui/strings';
import { NodeSessionDatabase } from './helpers/node-sqlite';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState, BackHandler, Platform } from 'react-native';
import type { ReactNode } from 'react';

jest.mock('../src/storage/open-session-store', () => ({ openSessionStore: jest.fn() }));
jest.mock('expo-audio', () => ({ useAudioPlayer: jest.fn() }));
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useSharedValue: (value: number) => ({ value, get: () => value, set: jest.fn() }),
  useReducedMotion: () => true,
  useAnimatedStyle: (style: () => object) => style(),
  withTiming: (target: number) => target,
  ReduceMotion: { System: 'system' },
  Easing: { out: () => () => 1, quad: () => 1 },
}));
jest.mock('../src/features/wheel', () => ({
  __esModule: true,
  default: ({ afterWheel, renderStage }: { afterWheel?: ReactNode; renderStage?: (face: ReactNode, legend: ReactNode) => ReactNode }) =>
    renderStage ? renderStage(null, null) : afterWheel ?? null,
  sliceColors: ['green'],
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'xmas' }));

const routes = { _layout: Layout, index: Home, setup: Setup, session: Session, history: History, settings: Settings, feedback: Feedback };
const english = translate('en');
const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name, disabled: false }));

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: jest.requireActual('react-native').View,
  GestureDetector: ({ children }: { children: ReactNode }) => children,
  usePanGesture: jest.fn(() => ({})),
}));

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
});

it('replays the tour from Settings and returns to a wheel that can still spin', async () => {
  const entropy = jest.fn(() => 3);
  const store = await createSessionStore(new NodeSessionDatabase(':memory:'), { nextUint32: entropy, now: () => 100 });
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  await press('Settings');
  await press('How to play');
  expect(await screen.findByText('Spin the wheel')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
  await press('Next');
  await press('Skip');
  expect((await store.getRandomWheel()).pending).toBeNull();
  expect(entropy).not.toHaveBeenCalled();
  await press('Spin');
  expect(await screen.findByText('₱300')).toBeOnTheScreen();
  expect(entropy).toHaveBeenCalledTimes(1);
});

it('recovers a Random result after losing the response and supports repeat spins and undo', async () => {
  const db = new NodeSessionDatabase(':memory:');
  const entropy = jest.fn(() => 3);
  const store = await createSessionStore(db, { nextUint32: entropy, now: () => 100 });
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  const spin = await screen.findByRole('button', { name: 'Spin' });
  db.commitFailure = 'after';
  await fireEvent.press(spin);
  await press('Reload wheel');
  expect(await screen.findByText('₱300')).toBeOnTheScreen();
  await press('Keep on wheel');
  await press('Spin');
  expect(await screen.findByText('₱300')).toBeOnTheScreen();
  expect(screen.getByText('Remove from wheel')).toBeOnTheScreen();
  const entriesBeforeRemoval = (await store.getRandomWheel()).entries;
  await press('Remove prize of ₱300 from wheel');
  await screen.findByRole('button', { name: 'Undo removal of ₱300' });
  expect((await store.getRandomWheel()).entries).toEqual(entriesBeforeRemoval.map((entry, index) =>
    index === 3 ? { ...entry, enabled: false } : entry,
  ));
  await press('Undo removal of ₱300');
  expect((await store.getRandomWheel()).entries).toEqual(entriesBeforeRemoval);
  expect(entropy).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('Host the next turn')).toBeNull();
});

it('shows a committed Random prize quietly after a background trip during its save', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  const entropy = jest.fn(() => 3);
  const store = await createSessionStore(new NodeSessionDatabase(':memory:'), { nextUint32: entropy, now: () => 100 });
  const subscription = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  const change = store.changeRandomWheel.bind(store);
  const deliver = Promise.withResolvers<void>();
  const committed = Promise.withResolvers<void>();
  jest.spyOn(store, 'changeRandomWheel').mockImplementationOnce(async (...args) => {
    const saved = await change(...args);
    committed.resolve();
    await deliver.promise;
    return saved;
  });
  jest.mocked(openSessionStore).mockResolvedValue(store);
  try {
    await renderRouter(routes, { initialUrl: '/' });
    await press('Spin');
    await committed.promise;
    expect(screen.getByRole('button', { name: 'Settings' })).toBeDisabled();
    const listener = subscription.mock.lastCall?.[1];
    expect(listener).toBeDefined();
    await act(async () => {
      listener?.('background');
      listener?.('active');
      deliver.resolve();
    });
    expect(await screen.findByText('₱300')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Settings', includeHiddenElements: true })).toBeDisabled();
    expect(screen.queryByText('Spinning…')).toBeNull();
    expect(entropy).toHaveBeenCalledTimes(1);
  } finally {
    deliver.resolve();
    subscription.mockRestore();
  }
});

it('keeps the Random prize editor and amount through reconciliation after a rolled-back save', async () => {
  const db = new NodeSessionDatabase(':memory:');
  const store = await createSessionStore(db, { nextUint32: () => 0, now: () => 100 });
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  await press('Edit prizes');
  await press('Add prize');
  await fireEvent.changeText(await screen.findByLabelText('Amount in pesos'), '350');
  db.commitFailure = 'before';
  await press('Save prize');
  await press('Reload wheel');
  expect(await screen.findByLabelText('Amount in pesos')).toHaveDisplayValue('350');
  await press('Save prize');
  expect(await screen.findByRole('button', { name: 'Edit ₱350' })).toBeOnTheScreen();
  expect((await store.getRandomWheel()).entries.filter((entry) => entry.amountCentavos === 35000)).toHaveLength(1);
});

it('can resume a Budgeted wheel even when Random state is unreadable', async () => {
  const store = await createSessionStore(new NodeSessionDatabase(':memory:'), { nextUint32: () => 0, now: () => 100 });
  await store.createSession({ id: 'saved', gifts: [{ amountCentavos: 5000, quantity: 1 }] });
  await store.commitSpin('saved', 1);
  jest.spyOn(store, 'getRandomWheel').mockRejectedValue(new Error('Invalid saved prizes'));
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  await press('Budgeted mode');
  await press('Resume session');
  expect(await screen.findByRole('button', { name: english('Continue') })).toBeOnTheScreen();
});

it('falls back to Setup when Modes cannot read the active Budgeted session', async () => {
  const store = await createSessionStore(new NodeSessionDatabase(':memory:'), { nextUint32: () => 0, now: () => 100 });
  await store.createSession({ id: 'saved', gifts: [{ amountCentavos: 5000, quantity: 1 }] });
  await store.commitSpin('saved', 1);
  jest.spyOn(store, 'getActiveSession').mockRejectedValueOnce(new Error('Read unavailable'));
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  await press('Modes');
  await press(english('Budgeted mode'));
  expect(await screen.findByText(english('You have a gift wheel in progress.'))).toBeOnTheScreen();
  expect(screen.getByText('A result is ready to reveal.')).toBeOnTheScreen();
  await press(english('Resume session'));
  expect(await screen.findByText('₱50')).toBeOnTheScreen();
  expect((await store.getSession('saved'))?.pendingDraw?.ordinal).toBe(1);
});

it('ignores a late active session read after closing and reopening Modes', async () => {
  const store = await createSessionStore(new NodeSessionDatabase(':memory:'), { nextUint32: () => 0, now: () => 100 });
  await store.createSession({ id: 'saved', gifts: [{ amountCentavos: 5000, quantity: 1 }] });
  await store.commitSpin('saved', 1);
  const active = await store.getActiveSession();
  const delayed = Promise.withResolvers<typeof active>();
  const readActive = jest.spyOn(store, 'getActiveSession').mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(null);
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  await screen.findByRole('button', { name: english('Spin') });
  expect(readActive).not.toHaveBeenCalled();
  await press('Modes');
  await waitFor(() => expect(readActive).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('button', { name: english('Budgeted mode') })).toBeDisabled();
  await press('Close wheel modes');
  await press('Modes');
  await screen.findByRole('button', { name: english('Budgeted mode'), disabled: false });
  expect(readActive).toHaveBeenCalledTimes(2);
  await act(async () => { delayed.resolve(active); });
  expect(screen.getByRole('button', { name: english('Budgeted mode') })).toBeEnabled();
  expect(screen.queryByRole('button', { name: english('Resume session') })).toBeNull();
  expect(screen.queryByText('A result is ready to reveal.')).toBeNull();
  expect(screen).toHavePathname('/');
});

it('sets up a wheel, reconciles a lost spin response and opens its saved summary from history', async () => {
  const db = new NodeSessionDatabase(':memory:');
  const entropy = jest.fn(() => 0);
  const store = await createSessionStore(db, { nextUint32: entropy, now: () => 100 });
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  await press('Modes');
  await press('Budgeted mode');
  await press('Review gift pool');
  await press('Start session');
  const spin = await screen.findByRole('button', { name: 'Spin for the next gift' });
  db.commitFailure = 'after';
  await fireEvent.press(spin);
  await press(english('Reload saved state'));
  expect(await screen.findByText('Your pamasko!')).toBeOnTheScreen();
  await press(english('Continue'));
  await press('Start turn 2');
  await press('End session');
  await press('End session now');
  await press('Back to home');
  await press('Modes');
  await press('Session history');
  await press('View summary');
  expect(await screen.findByText('19 gifts left · ₱3,550')).toBeOnTheScreen();
  expect(entropy).toHaveBeenCalledTimes(1);
});

it('keeps a Budgeted gift pending on Android Back and finishes after explicit acknowledgement', async () => {
  const store = await createSessionStore(new NodeSessionDatabase(':memory:'), { nextUint32: () => 0, now: () => 100 });
  await store.createSession({ id: 'saved', gifts: [{ amountCentavos: 5000, quantity: 1 }] });
  await store.commitSpin('saved', 1);
  const commit = jest.spyOn(store, 'commitSpin');
  const reveal = jest.spyOn(store, 'revealSpin');
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  await press('Modes');
  const resume = await screen.findByRole('button', { name: english('Resume session') });
  expect(screen.getByText('A result is ready to reveal.')).toBeOnTheScreen();
  expect(screen.queryByText('₱50')).toBeNull();
  await fireEvent.press(resume);
  expect(await screen.findByText('Your pamasko!')).toBeOnTheScreen();
  expect(screen).toHavePathnameWithParams('/session?id=saved');
  await fireEvent(screen.getByTestId('prize-dialog'), 'requestClose');
  expect(await screen.findByRole('button', { name: 'Spin' })).toBeOnTheScreen();
  expect((await store.getSession('saved'))?.pendingDraw?.ordinal).toBe(1);
  await press('Modes');
  await press('Session history');
  expect(await screen.findByText('A result is ready to reveal.')).toBeOnTheScreen();
  await press(english('Resume session'));
  expect(await screen.findByText('₱50')).toBeOnTheScreen();
  expect(reveal).not.toHaveBeenCalled();
  await press(english('Continue'));
  expect(await screen.findByText('Session complete')).toBeOnTheScreen();
  expect(await screen.findByText('0 gifts left · ₱0')).toBeOnTheScreen();
  expect(commit).not.toHaveBeenCalled();
  expect(reveal).toHaveBeenCalledTimes(1);
});

it.each([['playing', 'Spin for the next gift'], ['handoff', 'Start turn 2']])(
  'cancels the Budgeted end confirmation with Back during %s', async (phase, action) => {
    const store = await createSessionStore(new NodeSessionDatabase(':memory:'), { nextUint32: () => 0, now: () => 100 });
    await store.createSession({ id: 'saved', gifts: [{ amountCentavos: 5000, quantity: 2 }] });
    if (phase === 'handoff') {
      await store.commitSpin('saved', 1);
      await store.revealSpin('saved', 1);
    }
    const before = await store.getSession('saved');
    jest.mocked(openSessionStore).mockResolvedValue(store);
    await renderRouter(routes, { initialUrl: '/' });
    await press('Modes');
    await press(english('Resume session'));
    await press('End session');
    expect(screen.getByRole('header', { name: 'End this session?' })).toBeOnTheScreen();
    await act(async () => { router.back(); });
    expect(await screen.findByRole('button', { name: action })).toBeEnabled();
    expect(screen.queryByRole('header', { name: 'End this session?' })).toBeNull();
    expect(await store.getSession('saved')).toEqual(before);

    await act(async () => { router.back(); });
    expect(await screen.findByRole('button', { name: 'Spin' })).toBeOnTheScreen();
  },
);

it('handles Android system Back from a directly linked Budgeted confirmation', async () => {
  const store = await createSessionStore(new NodeSessionDatabase(':memory:'), { nextUint32: () => 0, now: () => 100 });
  await store.createSession({ id: 'saved', gifts: [{ amountCentavos: 5000, quantity: 2 }] });
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/session?id=saved' });
  await screen.findByRole('button', { name: 'Spin for the next gift' });
  expect(router.canGoBack()).toBe(false);

  const android = jest.replaceProperty(Platform, 'OS', 'android');
  const remove = jest.fn();
  const back = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
  try {
    await press('End session');
    const listener = back.mock.lastCall?.[1];
    expect(listener).toBeDefined();
    await act(async () => { expect(listener?.({ type: 'hardwareBackPress', timeStamp: 0 })).toBe(true); });
    expect(screen.getByRole('button', { name: 'Spin for the next gift' })).toBeEnabled();
    expect(screen.queryByRole('header', { name: 'End this session?' })).toBeNull();
    expect(remove).toHaveBeenCalledTimes(1);
    expect((await store.getActiveSession())?.id).toBe('saved');
  } finally {
    back.mockRestore();
    android.restore();
  }
});

it('preserves the reviewed setup when the session write rolls back', async () => {
  const db = new NodeSessionDatabase(':memory:');
  const store = await createSessionStore(db, { nextUint32: () => 0, now: () => 100 });
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  await press('Modes');
  await press('Budgeted mode');
  await fireEvent.changeText(await screen.findByLabelText('Quantity, row 1'), '7');
  await press('Review gift pool');
  await act(async () => { router.back(); });
  expect(await screen.findByLabelText('Quantity, row 1')).toHaveDisplayValue('7');
  await press('Review gift pool');
  db.commitFailure = 'before';
  await press('Start session');
  expect(await screen.findByText(english('Couldn’t start this wheel. Your edits are here. Try starting again.'))).toBeOnTheScreen();
  expect(screen.getByText('7 in 19')).toBeOnTheScreen();
  expect(await store.getActiveSession()).toBeNull();
  await press('Start session');
  expect(await screen.findByRole('button', { name: 'Spin for the next gift' })).toBeOnTheScreen();
  expect((await store.getActiveSession())?.remainingGiftCount).toBe(19);
});

it('offers a way home from a malformed session link', async () => {
  const store = await createSessionStore(new NodeSessionDatabase(':memory:'), { nextUint32: () => 0, now: () => 100 });
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/session?id=%20' });
  expect(await screen.findByText('This session could not be found.')).toBeOnTheScreen();
  await press('Go home');
  expect(await screen.findByRole('button', { name: 'Spin' })).toBeOnTheScreen();
});

it('offers explicit resume when a failed Start already saved a different draft', async () => {
  const db = new NodeSessionDatabase(':memory:');
  const store = await createSessionStore(db, { nextUint32: () => 0, now: () => 100 });
  jest.mocked(openSessionStore).mockResolvedValue(store);
  await renderRouter(routes, { initialUrl: '/' });
  await press('Modes');
  await press('Budgeted mode');
  await press('Review gift pool');
  db.commitFailure = 'after';
  jest.spyOn(store, 'getActiveSession').mockRejectedValueOnce(new Error('Read unavailable'));
  await press('Start session');
  await screen.findByText(english('Couldn’t start this wheel. Your edits are here. Try starting again.'));
  await press('Edit gift pool');
  await fireEvent.changeText(await screen.findByLabelText('Quantity, row 1'), '7');
  await press('Review gift pool');
  await press('Start session');
  expect(await screen.findByText(english('You have a gift wheel in progress.'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Spin for the next gift' })).toBeNull();
  await press('Resume session');
  expect(await screen.findByRole('button', { name: 'Spin for the next gift' })).toBeOnTheScreen();
  expect((await store.getActiveSession())?.remainingGiftCount).toBe(20);
});


import { router } from 'expo-router';

