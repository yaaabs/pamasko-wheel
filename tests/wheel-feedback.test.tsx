import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { createAudioPlayer, preload } from 'expo-audio';
import { notificationAsync } from 'expo-haptics';
import { router } from 'expo-router';
import { AccessibilityInfo, AppState, Platform, Vibration } from 'react-native';

import { usePendingSpin } from '../src/features/random-wheel-motion';
import { spinPreferencesStorage } from '../src/storage/spin-preferences';
import { SpinHeaderControls, SpinSettingsControls } from '../src/ui/spin-settings';
import { SoundProvider, useSpinSettings, useSpinSpeed, useWheelTick } from '../src/ui/wheel-sound';

jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), preload: jest.fn(), useAudioPlayer: jest.fn() }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../src/storage/spin-preferences', () => ({ spinPreferencesStorage: { getItem: jest.fn(), setItem: jest.fn() } }));

const originalAppState = AppState.currentState;
let saved: string | null;

beforeEach(() => {
  saved = null;
  AppState.currentState = 'active';
  jest.mocked(spinPreferencesStorage.getItem).mockImplementation(() => saved);
  jest.mocked(spinPreferencesStorage.setItem).mockImplementation((_key, value) => { saved = value; });
  jest.mocked(preload).mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  AppState.currentState = originalAppState;
});

it('defaults to Showtime and saves speed and winner vibration across provider mounts', async () => {
  await render(<SoundProvider><SpinSettingsControls /></SoundProvider>);
  await fireEvent.press(screen.getByRole('button', { name: 'Spin speed, Showtime', expanded: false }));
  expect(screen.getByRole('radio', { name: 'Showtime, 10 sec', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('switch', { name: 'Result vibration', checked: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Quick, 2.2 sec' }));
  expect(screen.getByRole('button', { name: 'Spin speed, Quick', expanded: false })).toBeOnTheScreen();
  await fireEvent(screen.getByRole('switch', { name: 'Result vibration' }), 'valueChange', false);
  expect(screen.getByRole('switch', { name: 'Wheel sound', checked: false })).toBeOnTheScreen();
  await screen.unmount();

  const { result } = await renderHook(() => ({ speed: useSpinSpeed(), tick: useWheelTick(), settings: useSpinSettings() }),
    { wrapper: SoundProvider });
  expect(result.current.speed).toBe('quick');
  expect(result.current.settings.preferences.vibration).toBe(false);
  expect(result.current.tick).toBeUndefined();
  expect(createAudioPlayer).not.toHaveBeenCalled();
});

it('opens the routed Settings screen from the gear', async () => {
  await render(<SoundProvider><SpinHeaderControls /></SoundProvider>);
  await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
  expect(router.push).toHaveBeenCalledWith('/settings');
});

it.each([
  { speed: 'classic', value: 'classic', vibration: false, defaultVibration: false },
  { speed: 'quick', value: 'quick', vibration: true, defaultVibration: true },
  { speed: undefined, value: 'showtime', vibration: 'false', defaultVibration: true },
  { speed: 'fastest', value: 'showtime', vibration: false, defaultVibration: false },
])('reads stored speed $speed with the saved boolean feedback preference', async ({ speed, value, vibration, defaultVibration }) => {
  saved = JSON.stringify({ speed, vibration, sound: false });
  const { result } = await renderHook(useSpinSettings, { wrapper: SoundProvider });
  expect(result.current.preferences).toEqual({ speed: value, sound: false, vibration: defaultVibration });
});

it('drops stale and background ticks, spaces feedback, and skips audio after a slow seek', async () => {
  saved = JSON.stringify({ sound: true, vibration: true });
  const status = { isLoaded: true, playing: false, isBuffering: false, currentTime: 0 };
  const player = { currentStatus: status, play: jest.fn(), remove: jest.fn(), seekTo: jest.fn() };
  jest.mocked(createAudioPlayer).mockReturnValue(player as unknown as ReturnType<typeof createAudioPlayer>);
  let now = 1000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(performance, 'now').mockImplementation(() => now);
  const vibrate = jest.spyOn(Vibration, 'vibrate');
  const { result, rerender, unmount } = await renderHook(useWheelTick, { wrapper: SoundProvider });
  const tick = result.current!;
  await rerender(undefined);
  expect(result.current).toBe(tick);
  expect(createAudioPlayer).toHaveBeenCalledTimes(1);

  tick(now - 71);
  AppState.currentState = 'background';
  tick(now);
  AppState.currentState = 'active';
  expect(player.play).not.toHaveBeenCalled();

  tick(now);
  tick(now);
  expect(player.play).toHaveBeenCalledTimes(1);

  let finishSeek!: () => void;
  player.seekTo.mockReturnValue(new Promise<void>(resolve => { finishSeek = resolve; }));
  status.currentTime = 0.027;
  now += 45;
  tick(now);
  now += 71;
  await act(() => finishSeek());
  expect(player.seekTo).toHaveBeenCalledTimes(1);
  expect(player.play).toHaveBeenCalledTimes(1);
  expect(notificationAsync).not.toHaveBeenCalled();
  expect(vibrate).not.toHaveBeenCalled();
  await unmount();
  expect(player.remove).toHaveBeenCalledTimes(1);
});

it('waits for the web player itself to load before playing a tick', async () => {
  const browser = jest.replaceProperty(Platform, 'OS', 'web');
  try {
    saved = JSON.stringify({ sound: true });
    const player = { isLoaded: false, currentStatus: { isLoaded: true, playing: false, currentTime: 0 },
      play: jest.fn(), remove: jest.fn() };
    jest.mocked(createAudioPlayer).mockReturnValue(player as unknown as ReturnType<typeof createAudioPlayer>);
    const { result } = await renderHook(useWheelTick, { wrapper: SoundProvider });
    result.current?.();
    expect(player.play).not.toHaveBeenCalled();
    player.isLoaded = true;
    result.current?.();
    expect(player.play).toHaveBeenCalledTimes(1);
  } finally {
    browser.restore();
  }
});

it('keeps the timer and speed for the saved result when the settings change mid-spin', async () => {
  jest.useFakeTimers();
  saved = '{"speed":"quick"}';
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  try {
    const { result, rerender } = await renderHook((id: number | undefined) => ({
      pending: usePendingSpin(id),
      settings: useSpinSettings(),
    }), { initialProps: undefined, wrapper: SoundProvider });
    await rerender(1);
    expect(result.current.pending).toMatchObject({ spinning: true, speed: 'quick' });
    await act(() => result.current.settings.update({ speed: 'showtime' }));
    expect(result.current.pending).toMatchObject({ spinning: true, speed: 'quick' });
    await act(() => { jest.advanceTimersByTime(2599); });
    expect(result.current.pending.spinning).toBe(true);
    await act(() => { jest.advanceTimersByTime(1); });
    expect(result.current.pending).toMatchObject({ spinning: false, newResult: false });
    await rerender(undefined);
    await rerender(2);
    expect(result.current.pending).toMatchObject({ spinning: true, speed: 'showtime' });
    await act(() => result.current.pending.settle());
    expect(result.current.pending).toMatchObject({ spinning: false, newResult: true });
  } finally {
    jest.useRealTimers();
  }
});

it.each(['inactive', 'background', 'reduce motion'] as const)('settles quietly after %s interrupts motion', async (interrupt) => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const app = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  const accessibility = jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  const { rerender, result } = await renderHook((id: number | undefined) => usePendingSpin(id),
    { initialProps: undefined, wrapper: SoundProvider });
  await rerender(1);
  expect(result.current.spinning).toBe(true);
  await act(() => {
    if (interrupt === 'reduce motion') accessibility.mock.lastCall?.[1](true);
    else app.mock.lastCall?.[1](interrupt);
  });
  expect(result.current).toMatchObject({ spinning: false, newResult: false, celebrate: false });
});

it('reveals a fresh saved result immediately with reduced motion already enabled', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const { rerender, result } = await renderHook((id: number | undefined) => usePendingSpin(id),
    { initialProps: undefined, wrapper: SoundProvider });
  await rerender(1);
  expect(result.current).toMatchObject({ spinning: false, newResult: true, celebrate: false });
});
