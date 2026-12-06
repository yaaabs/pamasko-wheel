import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { router, useLocalSearchParams } from 'expo-router';
import { Linking, Platform, Share, Text } from 'react-native';

import Feedback from '../src/app/feedback';
import Settings from '../src/app/settings';

let mockSupportEmail: unknown;
jest.mock('expo-constants', () => {
  const actual = jest.requireActual('expo-constants');
  return {
    ...actual,
    __esModule: true,
    default: Object.create(actual.default, {
      expoConfig: { get: () => ({ version: '2.3.4', extra: { supportEmail: mockSupportEmail } }) },
    }),
  };
});

jest.mock('../src/ui/spin-settings', () => ({ SpinSettingsControls: () => null }));

function Home() {
  const { tour } = useLocalSearchParams<{ tour: string }>();
  return <Text>{tour === '1' ? 'Tour started' : 'Wheel'}</Text>;
}

const routes = { index: Home, settings: Settings, feedback: Feedback };
const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
const message = () => screen.getByLabelText('Your message');

beforeEach(() => {
  mockSupportEmail = undefined;
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('opens the selected feedback form from Settings and hides contact when no email is configured', async () => {
  await renderRouter(routes, { initialUrl: '/settings' });
  expect(screen.getByText('Version 2.3.4')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Contact support' })).toBeNull();

  await press('Suggest a feature');
  expect(await screen.findByText('What would you like to do with Pamasko Wheel?')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Open email' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Share draft' })).toBeDisabled();
  await fireEvent.changeText(message(), '  \n ');
  expect(screen.getByRole('button', { name: 'Share draft' })).toBeDisabled();
});

it('returns to the existing wheel and passes the tutorial request', async () => {
  await renderRouter(routes, { initialUrl: '/' });
  await act(() => router.push('/settings'));
  await press('How to play');
  expect(await screen.findByText('Tour started')).toBeOnTheScreen();
  expect(router.canGoBack()).toBe(false);
});

it('opens an encoded email draft for the configured support address without clearing it', async () => {
  mockSupportEmail = ' help+wheel@example.test ';
  const openEmail = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderRouter(routes, { initialUrl: '/settings' });
  await press('Contact support');
  expect(await screen.findByText('What do you need help with?')).toBeOnTheScreen();
  const draft = '🎁 ₱50 & bcc=another? #\nSecond line';
  await fireEvent.changeText(message(), draft);
  expect(openEmail).not.toHaveBeenCalled();

  await press('Open email');
  const [url] = openEmail.mock.calls[0];
  const [address, query] = url.split('?');
  expect(address).toBe('mailto:help%2Bwheel@example.test');
  expect(Array.from(new URLSearchParams(query))).toEqual([
    ['subject', 'Pamasko Wheel: Contact support'],
    ['body', `${draft.replace('\n', '\r\n')}\r\n\r\nApp version: 2.3.4\r\nPlatform: ${Platform.OS === 'ios' ? 'iOS' : 'Android'}`],
  ]);
  expect(message()).toHaveDisplayValue(draft);
});

it('keeps an editable draft and exposes a selectable preview when handing off fails or is canceled', async () => {
  mockSupportEmail = 'help@example.test';
  jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('No email handler'));
  const share = jest.spyOn(Share, 'share')
    .mockRejectedValueOnce(new Error('No share handler'))
    .mockResolvedValueOnce({ action: Share.dismissedAction, activityType: undefined });

  await renderRouter(routes, { initialUrl: '/feedback?type=bug' });
  await fireEvent.changeText(message(), 'The wheel stopped.');
  await press('Open email');
  expect(await screen.findByText(/Could not open an email app/)).toBeOnTheScreen();
  expect(message()).toHaveDisplayValue('The wheel stopped.');

  await press('Share draft');
  expect(await screen.findByText(/Could not open the share menu/)).toBeOnTheScreen();
  expect(screen.getByText(/^Pamasko Wheel: Report a bug/)).toHaveProp('selectable', true);
  await fireEvent.changeText(message(), 'The wheel stopped after a spin.');
  await press('Share draft');
  expect(screen.queryByText(/Could not open the share menu/)).toBeNull();
  expect(message()).toHaveDisplayValue('The wheel stopped after a spin.');
  expect(share).toHaveBeenLastCalledWith({ message: expect.stringContaining('The wheel stopped after a spin.') });
});
