import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { useAppPreferences, useThemedStyles, type AppColors } from '../ui/app-preferences';
import { AccessibilityInfo, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { randomPrizePool, type RandomWheelSnapshot } from '../domain/random-wheel';
import type { SessionSnapshot } from '../domain/session';
import { spinPreferencesStorage } from '../storage/spin-preferences';
import { AppIcon } from '../ui/app-icon';
import { Action, body, money, useCompactWheelStage, useWheelDiameter, WheelStage } from '../ui/common';
import PrizeDialog from './random-prize-dialog';
import PrizeEditor from './random-prize-editor';
import { usePendingSpin } from './random-wheel-motion';
import Wheel from './wheel';
import WheelModesDialog from './wheel-modes-dialog';
import WheelTutorial, { tutorialSteps } from './wheel-tutorial';

const tutorialPreferenceKey = 'wheel-tutorial-seen-v1';

function hasSeenTutorial() {
  try { return spinPreferencesStorage.getItem(tutorialPreferenceKey) === '1'; }
  catch { return false; }
}

type RandomWheelProps = {
  snapshot: RandomWheelSnapshot;
  busy: boolean;
  restored?: boolean;
  error?: string | null;
  onReload?: () => void;
  onSpin: () => void;
  onResolve: (remove: boolean) => void;
  onAdd: (amountCentavos: number) => void;
  onEdit: (id: string, amountCentavos: number) => void;
  onEnable: (id: string, enabled: boolean) => void;
  readBudgetedSession?: () => Promise<SessionSnapshot | null>;
  onBudgeted: (sessionId?: string) => void;
  onHistory: () => void;
  tutorialRequested?: boolean;
  onTutorialRequestHandled?: () => void;
  routeFocused?: boolean;
  onTutorialVisibilityChange?: (visible: boolean) => void;
};

export default function RandomWheel({ snapshot, busy, restored, error, onReload, onSpin, onResolve, onAdd, onEdit, onEnable,
  readBudgetedSession, onBudgeted, onHistory, tutorialRequested, onTutorialRequestHandled, routeFocused = true,
  onTutorialVisibilityChange }: RandomWheelProps) {
  const { t } = useAppPreferences();
  const styles = useThemedStyles(createStyles);
  const { pending } = snapshot;
  const diameter = useWheelDiameter();
  const compactStage = useCompactWheelStage();
  const { width, fontScale } = useWindowDimensions();
  const stackUtilities = width / fontScale < 300;
  const showUtilityIcons = width >= 360 && !stackUtilities;
  const [editing, setEditing] = useState(false);
  const [showModes, setShowModes] = useState(false);
  const [tutorial, setTutorial] = useState<{ step: number; source: 'modes' | 'help' } | null>(null);
  const [tutorialSeen, setTutorialSeen] = useState(hasSeenTutorial);
  const handledRequest = useRef(false);
  const [undoId, setUndoId] = useState<string>();
  const { spinning, settle, speed, reducedMotion, celebrate, newResult } = usePendingSpin(pending?.id, restored);
  const pool = pending?.poolBefore ?? randomPrizePool(snapshot.entries);
  const undoEntry = pending ? undefined : snapshot.entries.find(entry => entry.id === undoId && !entry.enabled);
  if (undoId && !pending && !undoEntry) setUndoId(undefined);
  const disabled = busy || !!pending || !!error;
  const modesDisabled = busy || !!pending;
  const activeTutorial = disabled || !routeFocused ? null : tutorial;
  const spinDisabled = disabled || editing || showModes || pool.length === 0;
  const showPrize = !!pending && !spinning && !activeTutorial;
  const showEditor = editing && !pending && !activeTutorial;
  const showPlayModal = showPrize || showEditor;
  const canStartTour = routeFocused && !disabled && !editing && !showModes && !tutorial;
  const modalVisible = showPlayModal || showModes || !!activeTutorial;
  const status = spinning ? t('Spinning…') : busy && !modalVisible ? t('Updating wheel…') : '';
  const restoreFocus = useRef<'play' | 'editor' | 'modes' | 'help' | null>(null);
  const spinButton = useRef<ComponentRef<typeof Pressable>>(null);
  const editButton = useRef<ComponentRef<typeof Pressable>>(null);
  const undoButton = useRef<ComponentRef<typeof Pressable>>(null);
  const modesButton = useRef<ComponentRef<typeof Pressable>>(null);
  const helpButton = useRef<ComponentRef<typeof Pressable>>(null);
  const detailsRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const detailsOffset = useRef(0);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const touring = !!activeTutorial;
  const targets = { spin: spinButton, edit: editButton, modes: modesButton };
  const [helpFocused, setHelpFocused] = useState(false);

  function refreshTutorialLayout() { setLayoutVersion(version => version + 1); }

  useLayoutEffect(() => {
    onTutorialVisibilityChange?.(touring);
    if (touring) {
      detailsOffset.current = 0;
      detailsRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [onTutorialVisibilityChange, touring]);

  useEffect(() => {
    if (!tutorialRequested) {
      handledRequest.current = false;
      return;
    }
    if (!canStartTour || handledRequest.current) return;
    handledRequest.current = true;
    setTutorial({ step: 0, source: 'help' });
    onTutorialRequestHandled?.();
  }, [canStartTour, onTutorialRequestHandled, tutorialRequested]);

  useEffect(() => {
    if (showPrize) restoreFocus.current = 'play';
    if (showEditor) restoreFocus.current = 'editor';
    if (modalVisible || !restoreFocus.current) return;
    const returnToModes = restoreFocus.current === 'modes';
    if (returnToModes ? modesDisabled : disabled) return;
    const frame = requestAnimationFrame(() => {
      const target = returnToModes ? modesButton.current : restoreFocus.current === 'help' ? helpButton.current :
        restoreFocus.current === 'editor' ? editButton.current :
        !spinDisabled ? spinButton.current : undoButton.current ?? editButton.current;
      if (target) {
        if (Platform.OS === 'web') target.focus();
        else AccessibilityInfo.sendAccessibilityEvent?.(target, 'focus');
      }
      restoreFocus.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [disabled, modalVisible, modesDisabled, showEditor, showPrize, spinDisabled]);

  useEffect(() => {
    if (status && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(status);
  }, [status]);

  function requestSpin() {
    if (spinDisabled || tutorial) return;
    onSpin();
  }

  function resolve(remove: boolean) {
    if (busy || error || !pending) return;
    setUndoId(remove ? pending.entryId : undefined);
    onResolve(remove);
  }

  function markTutorialSeen() {
    if (tutorialSeen) return;
    setTutorialSeen(true);
    try { spinPreferencesStorage.setItem(tutorialPreferenceKey, '1'); }
    catch { /* Keep the choice for this run. */ }
  }

  function dismissTutorial() {
    if (!tutorial) return;
    restoreFocus.current = tutorial.source;
    setTutorial(null);
  }

  function finishTutorial() {
    markTutorialSeen();
    dismissTutorial();
  }

  function closeModes() {
    setShowModes(false);
  }

  return <View style={styles.stageFrame}>
    <View style={styles.stageFrame} pointerEvents={touring ? 'none' : 'auto'}>
    <Wheel pool={pool} winner={pending?.giftIndex} spinning={spinning} speed={speed} reducedMotion={reducedMotion} onSettled={settle} onSpin={requestSpin}
      diameter={diameter} disabled={spinDisabled || !!tutorial} saving={busy && !pending}
      renderStage={(face, legend) => <WheelStage face={face} legend={legend} modalVisible={modalVisible}
        detailsRef={detailsRef} detailsLocked={touring} onDetailsLayout={refreshTutorialLayout}
        onDetailsScroll={({ nativeEvent }) => {
          detailsOffset.current = nativeEvent.contentOffset.y;
          if (touring) refreshTutorialLayout();
        }} controls={
        <View style={styles.actions}>
          <View onLayout={refreshTutorialLayout} accessibilityLiveRegion="polite">
            <Action tone="gold" ref={spinButton} label={status || t('Spin')} accessibilityState={{ busy: !!status }}
              onPress={requestSpin} disabled={spinDisabled} />
          </View>
          {undoEntry && <View style={styles.undo}>
            <Text accessibilityLiveRegion="polite" style={styles.undoText}>{t('{amount} removed', { amount: money(undoEntry.amountCentavos) })}</Text>
            <Action ref={undoButton} secondary label={t('Undo')} icon={<AppIcon name="undo" size={18} />}
              accessibilityLabel={t('Undo removal of {amount}', { amount: money(undoEntry.amountCentavos) })}
              disabled={disabled || modalVisible} onPress={() => onEnable(undoEntry.id, true)} />
          </View>}
        </View>} details={<>
          {!pool.length && <Text style={styles.message}>{t('No prizes on the wheel. Add or restore a prize to spin.')}</Text>}
          {error && !showPlayModal && <>
            <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
            {onReload && <Action secondary label={t('Reload wheel')} disabled={busy || showModes} onPress={onReload} />}
          </>}
          <View style={[styles.utilities, stackUtilities && styles.stackedUtilities]}>
            <View onLayout={refreshTutorialLayout} style={!stackUtilities && styles.utility}>
              <Action ref={editButton} secondary fill={!stackUtilities} label={t('Edit prizes')}
                icon={showUtilityIcons ? <AppIcon name="edit" size={18} /> : undefined}
                disabled={disabled || showPlayModal || showModes} onPress={() => { if (!tutorial) setEditing(true); }} />
            </View>
            <View onLayout={refreshTutorialLayout} style={!stackUtilities && styles.utility}>
              <Action ref={modesButton} secondary fill={!stackUtilities} label={t('Modes')}
                icon={showUtilityIcons ? <AppIcon name="random" size={18} /> : undefined} accessibilityState={{ expanded: showModes }}
                disabled={modesDisabled || showPlayModal || showModes} onPress={() => { if (!tutorial) setShowModes(true); }} />
            </View>
          </View>
          <Pressable ref={helpButton} accessibilityRole="button" accessibilityLabel={t('How to play')}
            disabled={!canStartTour} accessibilityState={{ disabled: !canStartTour }}
            onFocus={() => setHelpFocused(true)} onBlur={() => setHelpFocused(false)}
            onPress={() => { if (canStartTour) setTutorial({ step: 0, source: 'help' }); }}
            style={({ pressed }) => [styles.help, helpFocused && styles.helpFocus, pressed && styles.helpPressed,
              !canStartTour && styles.helpDisabled]}>
            <AppIcon name="info" size={18} />
            <Text style={styles.helpLabel}>{t('How to play')}</Text>
          </Pressable>
        </>} />} />
    </View>
    {showModes && routeFocused && <WheelModesDialog disabled={modesDisabled} readBudgetedSession={readBudgetedSession}
      onClose={() => { restoreFocus.current = 'modes'; closeModes(); }}
      onBudgeted={(id) => { closeModes(); onBudgeted(id); }}
      onHistory={() => { closeModes(); onHistory(); }}
      onTutorial={!tutorialSeen && !disabled ? () => {
        closeModes();
        setTutorial({ step: 0, source: 'modes' });
      } : undefined} />}
    {activeTutorial && <WheelTutorial step={activeTutorial.step} layoutVersion={layoutVersion}
      target={targets[tutorialSteps[activeTutorial.step].target]}
      scrollViewport={activeTutorial.step === 0 && !compactStage ? undefined : detailsRef} scrollOffset={detailsOffset}
      onSkip={finishTutorial} onDismiss={dismissTutorial}
      onBack={() => setTutorial({ ...activeTutorial, step: activeTutorial.step - 1 })}
      onNext={() => {
        if (activeTutorial.step === tutorialSteps.length - 1) finishTutorial();
        else setTutorial({ ...activeTutorial, step: activeTutorial.step + 1 });
      }} />}
    {showEditor && <PrizeEditor snapshot={snapshot} busy={busy} error={error} onReload={onReload}
      onClose={() => setEditing(false)} onAdd={onAdd} onEdit={onEdit} onEnable={onEnable} />}
    {showPrize && <PrizeDialog key={pending.id} amountCentavos={pending.amountCentavos} busy={busy} celebrate={celebrate} newResult={newResult}
      error={error} onReload={onReload} primaryLabel={t('Keep on wheel')} onPrimary={() => resolve(false)}
      onRemove={() => resolve(true)} />}
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  stageFrame: { flex: 1 },
  actions: { gap: 8 },
  message: { ...body, color: colors.pine, textAlign: 'center' },
  undo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    backgroundColor: colors.goldWash, borderRadius: 14, padding: 8, paddingLeft: 12 },
  undoText: { ...body, color: colors.pine, flexShrink: 1 },
  error: { ...body, color: colors.berry },
  utilities: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  stackedUtilities: { flexDirection: 'column' },
  utility: { flex: 1 },
  help: { alignSelf: 'center', flexDirection: 'row', gap: 8, minHeight: 48, maxWidth: '100%',
    alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 2,
    borderColor: 'transparent', paddingHorizontal: 14, paddingVertical: 8 },
  helpLabel: { color: colors.pine, flexShrink: 1, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  helpFocus: { borderColor: colors.pine },
  helpPressed: { backgroundColor: colors.goldWash },
  helpDisabled: { opacity: 0.45 },
});
