import { useLocales } from 'expo-localization';
import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import { spinPreferencesStorage } from '../storage/spin-preferences';
import { translate, type AppLanguage } from './strings';

export const lightColors = {
  pine: '#123D32', brand: '#123D32', cream: '#FBF5E9', gold: '#E5B65E', onCream: '#952E43',
  paper: '#FFFCF6', sheet: '#FBF5E9', surface: '#F3EADC', line: '#D6C8B2', muted: '#4B6559',
  goldWash: '#F7E5BC', onGold: '#123D32', berry: '#952E43', berryWash: '#FAE9EB', danger: '#A4262C',
  button: '#123D32', buttonBorder: '#123D32', fieldBorder: '#88765C',
};

export type AppColors = typeof lightColors;

const darkColors: AppColors = {
  ...lightColors,
  pine: '#E8F2E8', paper: '#14241E', sheet: '#1B2D25', surface: '#23382E', line: '#486253', muted: '#B4C8B8',
  goldWash: '#45381F', berry: '#F7A8B4', berryWash: '#4A2832', danger: '#FFA2A5',
  button: '#2D5748', buttonBorder: '#729B85', fieldBorder: '#789589',
};

type Appearance = 'system' | 'light' | 'dark';
type Language = 'system' | AppLanguage;

type Preferences = {
  appearance: Appearance;
  language: Language;
  locale: AppLanguage;
  scheme: 'light' | 'dark';
  colors: AppColors;
  t: ReturnType<typeof translate>;
  setAppearance: (value: Appearance) => void;
  setLanguage: (value: Language) => void;
};

const PreferencesContext = createContext<Preferences>({
  appearance: 'system', language: 'system', locale: 'en', scheme: 'light', colors: lightColors, t: translate('en'),
  setAppearance: () => {}, setLanguage: () => {},
});

function readPreference<T extends string>(key: string, allowed: readonly T[]): T | 'system' {
  try {
    const saved = spinPreferencesStorage.getItem(key);
    return allowed.find(option => option === saved) ?? 'system';
  } catch {
    return 'system';
  }
}

function savePreference(key: string, value: string) {
  try { spinPreferencesStorage.setItem(key, value); }
  catch { /* Keep the choice for this run if storage is unavailable. */ }
}

const appearanceKey = 'app-appearance';
const languageKey = 'app-language';

export function AppPreferencesProvider({ children }: PropsWithChildren) {
  const [appearance, setAppearance] = useState<Appearance>(() => readPreference(appearanceKey, ['light', 'dark']));
  const [language, setLanguage] = useState<Language>(() => readPreference(languageKey, ['en', 'fil']));
  const systemScheme = useColorScheme();
  const systemLanguage = useLocales().find(({ languageCode }) =>
    languageCode === 'en' || languageCode === 'fil' || languageCode === 'tl')?.languageCode;
  const scheme = appearance === 'system' ? systemScheme ?? 'light' : appearance;
  const preferredLanguage = systemLanguage === 'fil' || systemLanguage === 'tl' ? 'fil' : 'en';
  const locale = language === 'system' ? preferredLanguage : language;
  const t = useMemo(() => translate(locale), [locale]);

  return <PreferencesContext.Provider value={{
    appearance, language, locale, scheme, colors: scheme === 'dark' ? darkColors : lightColors, t,
    setAppearance: value => { setAppearance(value); savePreference(appearanceKey, value); },
    setLanguage: value => { setLanguage(value); savePreference(languageKey, value); },
  }}>{children}</PreferencesContext.Provider>;
}

export function useAppPreferences() { return useContext(PreferencesContext); }

export function useThemedStyles<T>(makeStyles: (colors: AppColors) => T) {
  const { colors } = useAppPreferences();
  return useMemo(() => makeStyles(colors), [colors, makeStyles]);
}
