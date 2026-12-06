import { useFocusEffect, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { useThemedStyles, type AppColors, useAppPreferences } from '../ui/app-preferences';
import { BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { SessionSnapshot } from '../domain/session';
import { buildWheelSegments } from '../domain/wheel';
import { AppIcon } from '../ui/app-icon';
import { Action, focusElement, money, Page, Title, useWheelDiameter, WheelStage } from '../ui/common';
import { fullTurns, gifts as giftCount, spins } from '../ui/strings';
import Wheel, { sliceColors } from './wheel';
import PrizeDialog from './random-prize-dialog';
import { usePendingSpin } from './random-wheel-motion';

type PlayProps = {
  session: SessionSnapshot;
  busy: boolean;
  restored?: boolean;
  onSpin: () => void;
  onReveal: () => void;
  onNext: () => void;
  onEnd: () => void;
  onHome: () => void;
  onBack: () => void;
};

export default function Play({ session, busy, restored, onSpin, onReveal, onNext, onEnd, onHome, onBack }: PlayProps) {
  const styles = useThemedStyles(createStyles);
  const { colors, t } = useAppPreferences();
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [showOdds, setShowOdds] = useState(false);
  const diameter = useWheelDiameter();
  const pending = session.pendingDraw;
  const confirmingEnd = confirmEnd && session.status === 'active' && !pending;
  const { spinning, celebrate, settle, speed, reducedMotion, newResult } = usePendingSpin(pending?.ordinal, restored);
  const hadResult = useRef(false);
  const focusAction = useRef<ComponentRef<typeof Pressable>>(null);
  const focusHeading = useRef<ComponentRef<typeof Text>>(null);
  const endAction = useRef<ComponentRef<typeof Pressable>>(null);
  const wasConfirmingEnd = useRef(false);
  const cancelEnd = useCallback(() => {
    if (!busy) setConfirmEnd(false);
  }, [busy]);

  usePreventRemove(confirmingEnd, cancelEnd);
  useFocusEffect(useCallback(() => {
    if (!confirmingEnd || Platform.OS !== 'android') return;
    // Android Back can exit a directly linked session with no previous route.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      cancelEnd();
      return true;
    });
    return () => subscription.remove();
  }, [cancelEnd, confirmingEnd]));

  useEffect(() => {
    if (wasConfirmingEnd.current === confirmingEnd) return;
    wasConfirmingEnd.current = confirmingEnd;
    const frame = requestAnimationFrame(() => focusElement(endAction.current ?? focusHeading.current));
    return () => cancelAnimationFrame(frame);
  }, [confirmingEnd]);

  useEffect(() => {
    if (pending) {
      hadResult.current = true;
    } else if (hadResult.current && !busy) {
      hadResult.current = false;
      const frame = requestAnimationFrame(() => focusElement(focusAction.current ?? focusHeading.current));
      return () => cancelAnimationFrame(frame);
    }
  }, [busy, pending]);

  if (session.status !== 'active') {
    return (
      <Page>
        <Title ref={focusHeading} tabIndex={Platform.OS === 'web' ? -1 : undefined}>
          {session.status === 'completed' ? t('Session complete') : t('Session ended early')}
        </Title>
        <View style={styles.panel}>
          <AppIcon name={session.status === 'completed' ? 'check' : 'gift'} color={colors.gold} size={26} />
          <Text style={styles.light}>{t('Total awarded')}</Text>
          <Text style={styles.total}>{money(session.awardedCentavos)}</Text>
          <Text style={styles.light}>{t('{gifts} awarded · {turns}', {
            gifts: giftCount(t, session.drawCount), turns: fullTurns(t, session.completedTurns),
          })}</Text>
        </View>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>{t('Undistributed gifts')}</Text>
          <Text style={styles.body}>{t('{gifts} left · {amount}', {
            gifts: giftCount(t, session.remainingGiftCount), amount: money(session.remainingCentavos),
          })}</Text>
          {session.remainingPool.filter(row => row.quantity > 0).map(row => (
            <Text key={row.amountCentavos} style={styles.undistributedRow}>{money(row.amountCentavos)} × {row.quantity}</Text>
          ))}
        </View>
        <Action label={t('Back to home')} onPress={onHome} disabled={busy} />
      </Page>
    );
  }

  if (confirmingEnd) {
    return (
      <Page>
        <Title ref={focusHeading} tabIndex={Platform.OS === 'web' ? -1 : undefined}>{t('End this session?')}</Title>
        <View style={styles.card}>
          <Text style={styles.body}>{t('The {gifts} left will stay undistributed. You can view the summary in history. This session cannot resume once ended.', {
            gifts: giftCount(t, session.remainingGiftCount),
          })}</Text>
        </View>
        <Action label={t('Keep playing')} disabled={busy} onPress={cancelEnd} />
        <Action tone="berry" label={t('End session now')} disabled={busy} onPress={onEnd} />
      </Page>
    );
  }

  if (session.phase === 'turn-complete') {
    return (
      <Page>
        <Title>{t('Host the next turn')}</Title>
        <View style={styles.panel}>
          <AppIcon name="next" color={colors.gold} size={28} />
          <Text style={styles.light}>{t('Next up')}</Text>
          <Text style={styles.next}>{t('Participant {number}', { number: session.turnNumber + 1 })}</Text>
          <Text style={styles.light}>{t('{spins} in their turn', { spins: spins(t, session.spinsPerTurn) })}</Text>
        </View>
        <Action tone="gold" ref={focusAction} label={t('Start turn {number}', { number: session.turnNumber + 1 })} disabled={busy} onPress={onNext} />
        <Action ref={endAction} secondary label={t('End session')} disabled={busy} onPress={() => setConfirmEnd(true)} />
      </Page>
    );
  }

  const spinNumber = session.drawCount - (session.turnNumber - 1) * session.spinsPerTurn + (pending ? 0 : 1);
  const pool = pending?.poolBefore ?? session.remainingPool;
  const segments = buildWheelSegments(pool);
  const countBefore = segments.reduce((total, segment) => total + segment.quantity, 0);
  const showResult = !!pending && !spinning;

  return (
    <>
      <Wheel pool={pool} winner={pending?.giftIndex} spinning={spinning} speed={speed} reducedMotion={reducedMotion}
        onSettled={settle} onSpin={onSpin} disabled={busy || !!pending} saving={busy && !pending}
        diameter={diameter}
        renderStage={(face, legend) => <WheelStage face={face} legend={legend} modalVisible={showResult}
          caption={<Text accessibilityRole="header" style={styles.caption}>{t('Participant {participant} · Spin {spin} of {total}', {
            participant: session.turnNumber, spin: spinNumber, total: session.spinsPerTurn,
          })}</Text>}
          controls={
            <View style={styles.controls} accessibilityLiveRegion="polite">
              <Action tone="gold" ref={focusAction} label={spinning ? t('Spinning…') : busy && !pending ? t('Saving…') : t('Spin for the next gift')}
                onPress={onSpin} disabled={busy || !!pending} accessibilityState={{ busy: spinning || (busy && !pending) }} />
            </View>
          }
          details={!pending ? <>
              <View style={styles.secondary}>
                <View style={styles.control}>
                  <Action secondary label={showOdds ? t('Hide gift odds') : t('View gift odds')}
                    accessibilityState={{ expanded: showOdds }} onPress={() => setShowOdds(!showOdds)} />
                </View>
                <View style={styles.control}>
                  <Action ref={endAction} secondary label={t('End session')} onPress={() => setConfirmEnd(true)} disabled={busy} />
                </View>
              </View>
            {showOdds && <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.heading}>{t('Gift odds')}</Text>
              {segments.map(segment => (
                <View key={segment.giftIndex} style={styles.oddsRow}>
                  <View style={[styles.swatch, { backgroundColor: sliceColors[segment.giftIndex % sliceColors.length] }]} />
                  <Text style={styles.row}>{t('{amount} · {count} of {total} ({percent}%)', {
                    amount: money(segment.amountCentavos), count: segment.quantity, total: countBefore,
                    percent: Number((segment.probability * 100).toFixed(1)),
                  })}</Text>
                </View>
              ))}
            </View>}
          </> : undefined}
        />}
      />
      {showResult && (
        <PrizeDialog amountCentavos={pending.amountCentavos} busy={busy} primaryLabel={t('Continue')}
          onPrimary={onReveal} onBack={onBack} celebrate={celebrate} newResult={newResult} />
      )}
    </>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  body: { color: colors.muted, fontSize: 17, lineHeight: 25 },
  caption: { color: colors.pine, backgroundColor: colors.goldWash, borderRadius: 12, overflow: 'hidden', paddingHorizontal: 12,
    paddingVertical: 7, textAlign: 'center', fontSize: 15, fontWeight: '700' },
  controls: { gap: 8 },
  secondary: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  control: { flexGrow: 1, flexBasis: 128 },
  heading: { color: colors.pine, fontSize: 21, fontWeight: '700' },
  row: { flexShrink: 1, fontSize: 16, lineHeight: 24, color: colors.pine },
  card: { padding: 16, gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: colors.surface },
  undistributedRow: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 8, color: colors.pine, fontSize: 16, lineHeight: 24 },
  oddsRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  swatch: { width: 12, height: 12, borderRadius: 6 },
  panel: { backgroundColor: colors.brand, padding: 22, borderRadius: 20, gap: 8 },
  light: { color: colors.cream, fontSize: 16 },
  total: { color: colors.gold, fontSize: 36, fontWeight: '800', fontVariant: ['tabular-nums'] },
  next: { color: colors.gold, fontSize: 27, fontWeight: '800' },
});


