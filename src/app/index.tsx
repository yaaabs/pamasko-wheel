import { useCallback, useState } from 'react';
import { useAppPreferences } from "../ui/app-preferences";
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';

import type { RandomWheelCommand } from '../domain/random-wheel';
import RandomWheel from '../features/random-wheel';
import { Action, Page } from '../ui/common';
import { LoadState } from '../ui/load-state';
import { SpinHeaderControls, useSpinSettingsLock } from '../ui/spin-settings';
import { useStore } from '../ui/store-context';
import { useFocusedData } from '../ui/use-focused-data';

export default function Home() {
  const { t } = useAppPreferences();
  const { tour } = useLocalSearchParams<{ tour?: string }>();
  const store = useStore();
  const state = useFocusedData(useCallback(() => store.getRandomWheel(), [store]), true);
  const readBudgetedSession = useCallback(() => store.getActiveSession(), [store]);
  const data = state.data;
  const [touring, setTouring] = useState(false);
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  useSpinSettingsLock(state.busy || !!data?.value.pending);
  const header = <Stack.Screen options={{ headerRight: () => touring ? null : <SpinHeaderControls /> }} />;
  if (!data) return <>{header}<Page>
    <LoadState {...state} />
    {state.error && <>
      <Action secondary label={t('Budgeted mode')} onPress={() => router.push('/setup')} />
      <Action secondary label={t('Session history')} onPress={() => router.push('/history')} />
    </>}
  </Page></>;
  const snapshot = data.value;

  function change(command: RandomWheelCommand) {
    if (state.error) return;
    void state.run(() => store.changeRandomWheel(snapshot.revision, command), state.replace);
  }

  return <>{header}<RandomWheel snapshot={snapshot} busy={state.busy} restored={data.restored}
      routeFocused={focused} onTutorialVisibilityChange={setTouring}
      tutorialRequested={tour === '1'} onTutorialRequestHandled={() => router.setParams({ tour: '' })}
      error={state.error ? t('The wheel could not be saved. Reload to check its saved state.') : null}
      onReload={state.reload}
      onSpin={() => change({ type: 'spin' })}
      onResolve={(remove) => {
        if (snapshot.pending) change({ type: 'resolve', drawId: snapshot.pending.id, remove });
      }}
      onAdd={(amountCentavos) => change({ type: 'add', amountCentavos })}
      onEdit={(id, amountCentavos) => change({ type: 'edit', id, amountCentavos })}
      onEnable={(id, enabled) => change({ type: 'enable', id, enabled })}
      readBudgetedSession={readBudgetedSession}
      onBudgeted={(id) => {
        if (id) router.push({ pathname: '/session', params: { id } });
        else router.push('/setup');
      }}
      onHistory={() => router.push('/history')} /></>;
}
