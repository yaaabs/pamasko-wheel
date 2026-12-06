import { fireEvent, render, screen } from '@testing-library/react-native';
import { useLocales, type Locale } from 'expo-localization';
import * as ReactNative from 'react-native';

import { spinPreferencesStorage } from '../src/storage/spin-preferences';
import { AppPreferencesProvider, useAppPreferences } from '../src/ui/app-preferences';
import { Action } from '../src/ui/common';

jest.mock('expo-localization', () => ({ useLocales: jest.fn() }));
jest.mock('../src/storage/spin-preferences', () => ({
  spinPreferencesStorage: { getItem: jest.fn(), setItem: jest.fn() },
}));

const settings = new Map<string, string>();

function PreferencesProbe() {
  const { colors, scheme, t, setAppearance, setLanguage } = useAppPreferences();
  return <ReactNative.View testID="preferences" style={{ backgroundColor: colors.paper }}>
    <ReactNative.Text>{`${scheme}: ${t('How to play')}`}</ReactNative.Text>
    <Action label="Choose light" onPress={() => setAppearance('light')} />
    <Action label="Choose English" onPress={() => setLanguage('en')} />
    <Action label="Follow the system" onPress={() => { setAppearance('system'); setLanguage('system'); }} />
  </ReactNative.View>;
}

const app = <AppPreferencesProvider><PreferencesProbe /></AppPreferencesProvider>;

beforeEach(() => {
  settings.clear();
  jest.mocked(spinPreferencesStorage.getItem).mockImplementation(key => settings.get(key) ?? null);
  jest.mocked(spinPreferencesStorage.setItem).mockImplementation((key, value) => { settings.set(key, value); });
  jest.mocked(useLocales).mockReturnValue([{ languageCode: 'fr' } as Locale, { languageCode: 'fil' } as Locale]);
});

it('follows system appearance and Filipino, persists overrides, and restores system settings', async () => {
  const system = jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('dark');
  try {
    const initial = await render(app);
    expect(screen.getByText('dark: Paano maglaro')).toBeOnTheScreen();
    expect(screen.getByTestId('preferences')).toHaveStyle({ backgroundColor: '#14241E' });
    await fireEvent.press(screen.getByRole('button', { name: 'Choose light' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Choose English' }));
    expect(screen.getByText('light: How to play')).toBeOnTheScreen();
    await initial.unmount();
    await render(app);
    expect(screen.getByText('light: How to play')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Follow the system' }));
    expect(screen.getByText('dark: Paano maglaro')).toBeOnTheScreen();
  } finally {
    system.mockRestore();
  }
});
