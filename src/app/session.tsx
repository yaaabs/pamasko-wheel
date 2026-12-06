import { useCallback } from 'react';
import { useAppPreferences } from "../ui/app-preferences";
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { validateSessionId } from '../domain/session';
import Play from '../features/play';
import { Action, Page, useBodyStyle } from '../ui/common';
import { LoadState } from '../ui/load-state';
import { useSpinSettingsLock } from '../ui/spin-settings';
import { useStore } from '../ui/store-context';
import { useFocusedData } from '../ui/use-focused-data';

export default function SessionScreen() {
  const { t } = useAppPreferences();
  const body = useBodyStyle();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const store = useStore();
  const read = useCallback(async () => {
    try {
      validateSessionId(id);
    } catch {
      return null;
    }
    return store.getSession(id);
  }, [id, store]);
  const state = useFocusedData(read);
  const session = state.data?.value;
  useSpinSettingsLock(state.busy || !!session?.pendingDraw);
  const home = () => router.dismissTo('/');
  if (state.error || !state.data) return <Page><LoadState {...state} /></Page>;
  if (!session) return <Page>
    <Text style={body}>{t('This session could not be found.')}</Text>
    <Action label={t('Go home')} onPress={home} />
  </Page>;
  return <Play key={session.id} session={session} busy={state.busy} restored={state.data.restored} onHome={home}
      onBack={() => { if (router.canGoBack()) router.back(); else home(); }}
      onSpin={() => void state.run(async () => {
        await store.commitSpin(session.id, session.drawCount + 1);
        return store.getSession(session.id);
      }, state.replace)}
      onReveal={() => {
        const draw = session.pendingDraw;
        if (draw) void state.run(() => store.revealSpin(session.id, draw.ordinal), state.replace);
      }}
      onNext={() => void state.run(() => store.nextParticipant(session.id, session.turnNumber), state.replace)}
      onEnd={() => void state.run(() => store.abandonSession(session.id), state.replace)} />;
}
