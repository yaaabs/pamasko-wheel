import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useThemedStyles, type AppColors, useAppPreferences } from '../ui/app-preferences';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { MAX_RANDOM_PESOS, MAX_RANDOM_PRIZES, type RandomPrize, type RandomWheelSnapshot } from '../domain/random-wheel';
import { AppIcon } from '../ui/app-icon';
import { Action, money } from '../ui/common';
import { SheetIconButton, WheelSheet } from '../ui/wheel-sheet';

type Draft = { id?: string; amount: string; requestedAmount?: number };

export default function PrizeEditor({ snapshot, busy, error, onReload, onClose, onAdd, onEdit, onEnable }: {
  snapshot: RandomWheelSnapshot; busy: boolean; error?: string | null; onReload?: () => void; onClose: () => void;
  onAdd: (amount: number) => void; onEdit: (id: string, amount: number) => void; onEnable: (id: string, enabled: boolean) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors, t } = useAppPreferences();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [validation, setValidation] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [focusedPrize, setFocusedPrize] = useState<string>();
  const [draftLauncher, setDraftLauncher] = useState<string>();
  const returnFocus = useRef(false);
  const launcherRef = useRef<ComponentRef<typeof Pressable>>(null);
  const disabled = busy || !!error;
  const maxPrizes = snapshot.entries.length >= MAX_RANDOM_PRIZES;
  const targetId = draftLauncher ?? (maxPrizes ? snapshot.entries[0]?.id : undefined);
  if (draft?.requestedAmount !== undefined && snapshot.entries.some(entry =>
    entry.amountCentavos === draft.requestedAmount && (draft.id === undefined || entry.id === draft.id))) {
    setDraft(null);
  }

  useEffect(() => {
    if (draft || disabled || !returnFocus.current) return;
    const frame = requestAnimationFrame(() => {
      const target = launcherRef.current;
      if (Platform.OS === 'web') target?.focus();
      else if (target) AccessibilityInfo.sendAccessibilityEvent?.(target, 'focus');
      returnFocus.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [draft, disabled]);

  function edit(entry?: RandomPrize) {
    setValidation(null);
    setFocused(false);
    setFocusedPrize(undefined);
    setDraftLauncher(entry?.id);
    returnFocus.current = true;
    setDraft({ id: entry?.id, amount: entry ? String(entry.amountCentavos / 100) : '' });
  }

  function save() {
    if (!draft || disabled) return;
    const input = draft.amount.trim();
    const pesos = Number(input);
    if (!/^\d+$/.test(input) || pesos < 1 || pesos > MAX_RANDOM_PESOS) {
      setValidation(t('Enter a whole-peso amount between ₱1 and {max}.', { max: money(MAX_RANDOM_PESOS * 100) }));
      return;
    }
    const amount = pesos * 100;
    if (snapshot.entries.some(entry => entry.amountCentavos === amount && entry.id !== draft.id)) {
      setValidation(t('{amount} already exists. Edit or restore that prize.', { amount: money(amount) }));
      return;
    }
    if (snapshot.entries.some(entry => entry.id === draft.id && entry.amountCentavos === amount)) {
      setDraft(null);
      return;
    }
    setDraft({ ...draft, requestedAmount: amount });
    if (draft.id) onEdit(draft.id, amount);
    else onAdd(amount);
  }

  function close() {
    if (busy) return;
    if (draft) {
      setDraft(null);
      setFocused(false);
    }
    else onClose();
  }

  const title = draft ? draft.id ? t('Edit prize') : t('Add a prize') : t('Edit prizes');
  return <WheelSheet title={title} closeLabel={draft ? t('Cancel prize draft') : t('Done')} testID="prize-editor"
    onClose={close} closeDisabled={busy} outsideLocked={!!draft}>
    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {error && onReload && <Action label={t('Reload wheel')} onPress={onReload} disabled={busy} />}
    {draft ? <>
      <Text style={styles.label}>{t('Amount in pesos')}</Text>
      <TextInput autoFocus accessibilityLabel={t('Amount in pesos')} inputMode="numeric" returnKeyType="done"
        value={draft.amount} editable={!disabled} onSubmitEditing={save} selectTextOnFocus
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onChangeText={(amount) => { setDraft({ id: draft.id, amount }); setValidation(null); }}
        style={[styles.input, focused && styles.focus]} />
      {validation && <Text accessibilityRole="alert" style={styles.error}>{validation}</Text>}
      <Action label={busy ? t('Saving…') : t('Save prize')} accessibilityState={{ busy }} disabled={disabled} onPress={save} />
      <Action secondary label={t('Cancel')} disabled={busy} onPress={close} />
    </> : <>
      <Text style={styles.description}>{t('Each prize on the wheel has an equal chance.')}</Text>
      <Action tone="gold" ref={targetId === undefined ? launcherRef : undefined} label={t('Add prize')}
        icon={<AppIcon name="add" size={20} />} onPress={() => edit()} disabled={disabled || maxPrizes} />
      {busy && <Text accessibilityLiveRegion="polite" style={styles.description}>{t('Saving…')}</Text>}
      {maxPrizes && <Text style={styles.description}>{t('All {count} prize slots are in use. Edit an existing prize to change its amount.', { count: MAX_RANDOM_PRIZES })}</Text>}
      {snapshot.entries.length === 0 && <Text style={styles.description}>{t('Prizes you add will appear here.')}</Text>}
      {snapshot.entries.length > 0 && <View style={styles.list}>
        {snapshot.entries.map((entry, index) => {
          const amount = money(entry.amountCentavos);
          const status = entry.enabled ? t('On the wheel') : t('Removed');
          return <View key={entry.id} style={[styles.row, index > 0 && styles.separator]}>
            <Pressable ref={targetId === entry.id ? launcherRef : undefined}
              accessibilityRole="button" accessibilityLabel={t('Edit {amount}', { amount })} accessibilityHint={status}
              accessibilityState={{ disabled }} disabled={disabled} onPress={() => edit(entry)}
              onFocus={() => setFocusedPrize(entry.id)} onBlur={() => setFocusedPrize(undefined)}
              style={({ pressed }) => [styles.prize, pressed && styles.prizePressed,
                focusedPrize === entry.id && styles.focus, disabled && styles.disabled]}>
              <View style={styles.prizeText}>
                <Text style={styles.amount}>{amount}</Text>
                <Text style={[styles.status, !entry.enabled && styles.removed]}>{status}</Text>
              </View>
              <AppIcon name="edit" size={17} color={colors.muted} />
            </Pressable>
            {entry.enabled
              ? <SheetIconButton name="remove" label={t('Remove {amount}', { amount })} disabled={disabled} onPress={() => onEnable(entry.id, false)} />
              : <Action secondary label={t('Restore')} accessibilityLabel={t('Restore {amount}', { amount })} disabled={disabled} onPress={() => onEnable(entry.id, true)} />}
          </View>;
        })}
      </View>}
    </>}
  </WheelSheet>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  description: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  label: { color: colors.pine, fontSize: 15, fontWeight: '700' },
  list: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 5 },
  separator: { borderTopWidth: 1, borderColor: colors.line },
  prize: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    flexGrow: 1, flexBasis: 122, maxWidth: '100%', minHeight: 54, paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: 11, borderWidth: 2, borderColor: 'transparent' },
  prizePressed: { backgroundColor: colors.goldWash },
  prizeText: { flexShrink: 1, gap: 2 },
  amount: { color: colors.pine, fontSize: 23, fontWeight: '800', fontVariant: ['tabular-nums'] },
  status: { color: colors.muted, fontSize: 13 },
  removed: { color: colors.berry },
  input: { color: colors.pine, backgroundColor: colors.surface, minHeight: 50, paddingHorizontal: 12, paddingVertical: 8,
    fontSize: 18, fontVariant: ['tabular-nums'], borderWidth: 2, borderColor: colors.muted, borderRadius: 10 },
  focus: { borderColor: colors.pine },
  disabled: { opacity: 0.48 },
  error: { color: colors.berry, fontSize: 16 },
});
