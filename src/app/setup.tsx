import { useCallback, useRef, useState } from 'react';
import { useAppPreferences, useThemedStyles, type AppColors } from '../ui/app-preferences';
import { router, usePreventRemove } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import type { GiftPool } from '../domain/gifts';
import Setup from '../features/setup';
import { AppIcon } from '../ui/app-icon';
import { Action, body, money, Page, Title, useBodyStyle } from '../ui/common';
import { LoadState } from '../ui/load-state';
import { useStore } from '../ui/store-context';
import { useFocusedData } from '../ui/use-focused-data';
import { gifts as giftCount } from '../ui/strings';

export default function SetupScreen() {
  const { t } = useAppPreferences();
  const styles = useThemedStyles(createStyles);
  const body = useBodyStyle();
  const store = useStore();
  const id = useRef<string | null>(null);
  const [review, setReview] = useState(false);
  const state = useFocusedData(useCallback(() => store.getActiveSession(), [store]));
  const active = state.data?.value;
  const allowNavigation = usePreventRemove(review && !active, () => {
    if (!state.busy) setReview(false);
  });

  function resume(sessionId: string) {
    setReview(false);
    allowNavigation();
    router.replace({ pathname: '/session', params: { id: sessionId } });
  }

  function start(gifts: GiftPool, spinsPerTurn: number) {
    void state.run(async () => {
      id.current ??= randomUUID();
      try {
        return { session: await store.createSession({ id: id.current, gifts, spinsPerTurn }), created: true };
      } catch (error) {
        const existing = await store.getActiveSession();
        if (existing) return { session: existing, created: false };
        throw error;
      }
    }, ({ session, created }) => {
      if (created) resume(session.id);
      else state.replace(session);
    });
  }

  if (!state.data) return <Page><LoadState {...state} /></Page>;
  if (active) return <Page>
    <Title>{t('You have a gift wheel in progress.')}</Title>
    <View style={styles.card}>
      <AppIcon name="budget" size={26} />
      <Text style={body}>{t('{gifts} left · {amount}', {
        gifts: giftCount(t, active.remainingGiftCount), amount: money(active.remainingCentavos),
      })}</Text>
      {active.pendingDraw && <Text style={body}>{t('A result is ready to reveal.')}</Text>}
    </View>
    <Action label={t('Resume session')} disabled={state.busy} onPress={() => resume(active.id)} />
  </Page>;
  return <Page formStep={review ? 'review' : 'edit'}>
    {state.error && <Text accessibilityRole="alert" style={styles.error}>{t('Couldn’t start this wheel. Your edits are here. Try starting again.')}</Text>}
    <Setup busy={state.busy} onStart={start} review={review} onReview={(next) => {
      if (next) Keyboard.dismiss();
      setReview(next);
    }} />
  </Page>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 8 },
  error: { ...body, color: colors.berry },
});
