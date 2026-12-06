import { fireEvent, render, screen } from '@testing-library/react-native';
import { useAudioPlayer } from 'expo-audio';
import { notificationAsync } from 'expo-haptics';
import { AppState, Platform, Vibration } from 'react-native';

import PrizeDialog from '../src/features/random-prize-dialog';
import { spinPreferencesStorage } from '../src/storage/spin-preferences';
import { SoundProvider, SoundToggle } from '../src/ui/wheel-sound';

jest.mock('expo-audio', () => ({ useAudioPlayer: jest.fn() }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('../src/storage/spin-preferences', () => ({ spinPreferencesStorage: { getItem: jest.fn(), setItem: jest.fn() } }));
jest.mock('react-native-reanimated', () => ({}));

const originalAppState = AppState.currentState;
beforeEach(() => {
  AppState.currentState = 'active';
});

afterEach(() => {
  AppState.currentState = originalAppState;
  jest.restoreAllMocks();
});

it('uses the supported dialog role prop on Android', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const { container } = await render(<PrizeDialog amountCentavos={30000} busy={false} celebrate={false}
    primaryLabel="Keep on wheel" onPrimary={jest.fn()} />);
  const [card] = container.queryAll(view => view.props.accessibilityViewIsModal === true);
  expect(card).toHaveProp('role', 'dialog');
  expect(card).not.toHaveProp('accessibilityRole');
});

it('dismisses Random by tapping the scrim without removing the prize', async () => {
  const keep = jest.fn();
  const remove = jest.fn();
  await render(<PrizeDialog amountCentavos={30000} busy={false} celebrate={false}
    primaryLabel="Keep on wheel" onPrimary={keep} onRemove={remove} />);
  await fireEvent.press(screen.getByTestId('prize-scrim', { includeHiddenElements: true }));
  expect(keep).toHaveBeenCalledTimes(1);
  expect(remove).not.toHaveBeenCalled();
  await screen.rerender(<PrizeDialog amountCentavos={30000} busy celebrate={false}
    primaryLabel="Keep on wheel" onPrimary={keep} onRemove={remove} />);
  const removeButton = screen.getByRole('button', { name: 'Remove prize of ₱300 from wheel' });
  expect(removeButton).toBeDisabled();
  await fireEvent.press(removeButton);
  await fireEvent.press(screen.getByTestId('prize-scrim', { includeHiddenElements: true }));
  expect(keep).toHaveBeenCalledTimes(1);
  expect(remove).not.toHaveBeenCalled();
});

it('requires explicit Budgeted acknowledgment and preserves the result on Back', async () => {
  const acknowledge = jest.fn();
  const back = jest.fn();
  await render(<PrizeDialog amountCentavos={30000} busy={false} celebrate={false}
    primaryLabel="Got my result" onPrimary={acknowledge} onBack={back} />);
  expect(screen.queryByTestId('prize-scrim', { includeHiddenElements: true })).toBeNull();
  await fireEvent(screen.getByTestId('prize-dialog'), 'requestClose');
  expect(back).toHaveBeenCalledTimes(1);
  expect(acknowledge).not.toHaveBeenCalled();
});

it('plays one applause cue for each fresh foreground result when sound is enabled', async () => {
  const player = { play: jest.fn() };
  jest.mocked(useAudioPlayer).mockReturnValue(player as unknown as ReturnType<typeof useAudioPlayer>);
  const view = (fresh: boolean) => <SoundProvider><SoundToggle />
    <PrizeDialog amountCentavos={5000} busy={false} celebrate={false} newResult={fresh}
      primaryLabel="Close" onPrimary={jest.fn()} />
  </SoundProvider>;
  await render(view(false));
  await fireEvent.press(screen.getByRole('switch', { name: 'Wheel sound' }));
  expect(player.play).not.toHaveBeenCalled();
  await screen.rerender(view(true));
  expect(player.play).toHaveBeenCalledTimes(1);
  await screen.rerender(view(true));
  expect(player.play).toHaveBeenCalledTimes(1);
  await screen.rerender(view(false));
  await screen.rerender(view(true));
  expect(player.play).toHaveBeenCalledTimes(2);
});

it('triggers iOS success haptics once for a fresh prize with sound off', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const view = (fresh: boolean) => <SoundProvider>
    <PrizeDialog amountCentavos={5000} busy={false} celebrate={false} newResult={fresh}
      primaryLabel="Close" onPrimary={jest.fn()} />
  </SoundProvider>;
  await render(view(false));
  expect(notificationAsync).not.toHaveBeenCalled();
  await screen.rerender(view(true));
  await screen.rerender(view(true));
  expect(notificationAsync).toHaveBeenCalledTimes(1);
  expect(useAudioPlayer).not.toHaveBeenCalled();
});

it('vibrates with one Android pulse for each fresh prize and skips a background reveal', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
  const player = { play: jest.fn() };
  jest.mocked(useAudioPlayer).mockReturnValue(player as unknown as ReturnType<typeof useAudioPlayer>);
  jest.mocked(spinPreferencesStorage.getItem).mockReturnValueOnce('{"sound":true}');
  const view = (fresh: boolean) => <SoundProvider>
    <PrizeDialog amountCentavos={5000} busy={false} celebrate={false} newResult={fresh}
      primaryLabel="Close" onPrimary={jest.fn()} />
  </SoundProvider>;
  await render(view(true));
  await screen.rerender(view(true));
  expect(vibrate).toHaveBeenCalledTimes(1);
  expect(vibrate).toHaveBeenCalledWith(100);
  expect(player.play).toHaveBeenCalledTimes(1);
  await screen.rerender(view(false));
  AppState.currentState = 'background';
  await screen.rerender(view(true));
  AppState.currentState = 'active';
  await screen.rerender(view(true));
  expect(player.play).toHaveBeenCalledTimes(1);
  expect(vibrate).toHaveBeenCalledTimes(1);
  expect(notificationAsync).not.toHaveBeenCalled();
});

it.each([
  { platform: 'android' as const, vibration: false },
  { platform: 'web' as const, vibration: true },
])('skips vibration on $platform when the saved preference is $vibration', async ({ platform, vibration }) => {
  jest.replaceProperty(Platform, 'OS', platform);
  const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
  jest.mocked(spinPreferencesStorage.getItem).mockReturnValueOnce(JSON.stringify({ vibration }));
  await render(<SoundProvider>
    <PrizeDialog amountCentavos={5000} busy={false} celebrate={false} newResult
      primaryLabel="Close" onPrimary={jest.fn()} />
  </SoundProvider>);
  expect(vibrate).not.toHaveBeenCalled();
  expect(notificationAsync).not.toHaveBeenCalled();
});
