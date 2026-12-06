import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppPreferencesProvider, useAppPreferences } from '../ui/app-preferences';
import { StoreProvider } from '../ui/store-context';
import { SoundProvider } from '../ui/wheel-sound';
import { SpinHeaderControls } from '../ui/spin-settings';
import { DisplayFontProvider } from '../ui/display-font';

export default function RootLayout() {
  return <GestureHandlerRootView style={{ flex: 1 }}>
    <AppPreferencesProvider><DisplayFontProvider><StoreProvider><SoundProvider><AppStack />
    </SoundProvider></StoreProvider></DisplayFontProvider></AppPreferencesProvider>
  </GestureHandlerRootView>;
}

function AppStack() {
  const { colors, scheme, t } = useAppPreferences();
  return <><StatusBar style={scheme === 'dark' ? 'light' : 'dark'} /><Stack screenOptions={{
    headerStyle: { backgroundColor: colors.paper }, headerTintColor: colors.pine,
    headerShadowVisible: false, contentStyle: { backgroundColor: colors.paper }, headerBackTitle: t('Back'),
  }}>
    <Stack.Screen name="index" options={{ title: 'Pamasko Wheel' }} />
    <Stack.Screen name="setup" options={{ title: t('Gift setup'), headerBackButtonMenuEnabled: false }} />
    <Stack.Screen name="session" options={{ title: t('Gift wheel'), headerRight: () => <SpinHeaderControls /> }} />
    <Stack.Screen name="history" options={{ title: t('Session history') }} />
    <Stack.Screen name="settings" options={{ title: t('Settings') }} />
    <Stack.Screen name="feedback" options={{ title: t('Feedback') }} />
  </Stack></>;
}
