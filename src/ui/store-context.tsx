import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { useAppPreferences } from "./app-preferences";
import { Platform, Text } from 'react-native';
import { openSessionStore } from '../storage/open-session-store';
import type { SessionStore } from '../storage/session-store';
import { Action, Page, Title, useBodyStyle } from './common';

const StoreContext = createContext<SessionStore | null>(null);

export function StoreProvider({ children }: PropsWithChildren) {
  const { t } = useAppPreferences();
  const body = useBodyStyle();
  const [store, setStore] = useState<SessionStore | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let mounted = true;
    let opened: SessionStore | undefined;
    openSessionStore().then((value) => {
      opened = value;
      if (mounted) setStore(value);
      else void value.close().catch(() => {});
    }, () => { if (mounted) setFailed(true); });
    return () => { mounted = false; if (opened) void opened.close().catch(() => {}); };
  }, [attempt]);
  if (store) return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
  return <Page><Title>Pamasko Wheel</Title>{Platform.OS === 'web'
    ? <Text style={body}>{t('Open this project in Expo Go on your phone to play.')}</Text>
    : failed ? <><Text style={body} accessibilityRole="alert">{t('Your saved sessions could not be opened.')}</Text>
      <Action label={t('Try again')} onPress={() => { setFailed(false); setAttempt(attempt + 1); }} /></>
    : <Text style={body}>{t('Opening saved sessions…')}</Text>}</Page>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('Session screens require a store.');
  return store;
}
