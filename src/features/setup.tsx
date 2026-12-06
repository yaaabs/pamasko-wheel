import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useThemedStyles, type AppColors, useAppPreferences } from '../ui/app-preferences';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { inspectGiftPool, type GiftPool } from '../domain/gifts';
import { MAX_SESSION_DENOMINATIONS, MAX_SESSION_GIFTS } from '../domain/session';
import { AppIcon } from '../ui/app-icon';
import { Action, Title, focusElement, money } from '../ui/common';
import { fullTurns, gifts as giftCount, spins, type Translate } from '../ui/strings';

const initialRows = [[50, 8], [100, 6], [200, 3], [500, 2], [1000, 1]].map(
  ([amount, quantity], id) => ({ id, amount: String(amount), quantity: String(quantity) }),
);
type Row = (typeof initialRows)[number];
type SetupProps = {
  onStart: (gifts: GiftPool, spins: number) => void;
  busy: boolean;
  review: boolean;
  onReview: (review: boolean) => void;
};

function readInventory(rows: Row[], t: Translate) {
  try {
    if (!rows.length) throw new Error(t('Add a denomination to build your gift pool.'));
    const gifts = rows.map(({ amount, quantity }, i) => {
      if (!/^\d+$/.test(amount) || Number(amount) < 1 || !Number.isSafeInteger(Number(amount) * 100)) {
        throw new Error(t('Row {row} needs a positive, whole-peso amount within the supported range.', { row: i + 1 }));
      }
      if (!/^\d+$/.test(quantity) || Number(quantity) > MAX_SESSION_GIFTS) {
        throw new Error(t('Row {row} needs a whole quantity from 0 to {max}.', { row: i + 1, max: MAX_SESSION_GIFTS }));
      }
      return { amountCentavos: Number(amount) * 100, quantity: Number(quantity) };
    });
    if (gifts.every(gift => gift.quantity === 0)) throw new Error(t('Give at least one denomination a quantity above zero.'));
    if (gifts.reduce((sum, gift) => sum + gift.quantity, 0) > MAX_SESSION_GIFTS) {
      throw new Error(t('Session gift count must be an integer between 1 and {max}.', { max: MAX_SESSION_GIFTS }));
    }
    return { inventory: inspectGiftPool(gifts), error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const localized = message === 'Duplicate gift amounts are not allowed.' || message === 'Gift budget exceeds exact safe-integer centavo arithmetic.'
      ? t(message) : message || t('Check the gift amounts and quantities.');
    return { inventory: null, error: localized };
  }
}

function readSpins(value: string, giftCount: number, t: Translate) {
  if (!/^\d+$/.test(value)) return t('Enter a whole number of spins per participant.');
  const count = Number(value);
  return count >= 1 && count <= giftCount ? null : t('Spins per participant must be an integer between 1 and {max}.', { max: giftCount });
}

function NumberField({ label, value, onChangeText }: {
  label: string; value: string; onChangeText: (value: string) => void;
}) {
  const s = useThemedStyles(createStyles);
  const [focused, setFocused] = useState(false);
  return <TextInput accessibilityLabel={label} inputMode="numeric" value={value} onChangeText={onChangeText}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    selectTextOnFocus underlineColorAndroid="transparent" style={[s.input, focused && s.focus]} />;
}

export default function Setup({ onStart, busy, review, onReview }: SetupProps) {
  const s = useThemedStyles(createStyles);
  const { colors, t } = useAppPreferences();
  const [rows, setRows] = useState(initialRows);
  const [spinInput, setSpinInput] = useState('1');
  const [focusedRemove, setFocusedRemove] = useState<number | null>(null);
  const nextId = useRef(initialRows.length);
  const { inventory, error: inventoryError } = readInventory(rows, t);
  const spinError = inventory && readSpins(spinInput, inventory.giftCount, t);
  const spinsPerTurn = Number(spinInput);
  const canReview = inventory !== null && !spinError;
  const reviewing = review && canReview;
  const wasReviewing = useRef(false);
  const heading = useRef<ComponentRef<typeof Text>>(null);
  const update = (id: number, key: 'amount' | 'quantity', value: string) =>
    setRows(current => current.map(row => row.id === id ? { ...row, [key]: value } : row));

  useEffect(() => {
    if (wasReviewing.current === reviewing) return;
    wasReviewing.current = reviewing;
    const frame = requestAnimationFrame(() => focusElement(heading.current));
    return () => cancelAnimationFrame(frame);
  }, [reviewing]);

  if (reviewing && inventory) {
    const { gifts, giftCount: count, totalCentavos: budget } = inventory;
    const turns = Math.floor(count / spinsPerTurn);
    const leftover = count % spinsPerTurn;
    return <View style={s.page}>
      <Title ref={heading} tabIndex={Platform.OS === 'web' ? -1 : undefined}>{t('Review your gift pool')}</Title>
      <View style={s.budget}>
        <AppIcon name="gift" color={colors.gold} />
        <Text style={s.budgetLabel}>{t('Total budget')}</Text>
        <Text selectable style={s.total}>{money(budget)}</Text>
        <Text style={s.budgetLabel}>{t('{gifts} · {spins} per participant', { gifts: giftCount(t, count), spins: spins(t, spinsPerTurn) })}</Text>
      </View>
      <View style={s.turns}>
        <Text accessibilityRole="header" style={s.heading}>{fullTurns(t, turns)}</Text>
        <Text style={s.body}>{leftover === 0 ? t('All gifts can be distributed.') : t(leftover === 1
          ? '{count} gift stays undistributed after the last full turn.'
          : '{count} gifts stay undistributed after the last full turn.', { count: leftover })}</Text>
      </View>
      <View style={s.card}>
        <Text accessibilityRole="header" style={s.heading}>{t('Starting odds')}</Text>
        <Text style={s.body}>{t('Each gift has an equal chance. Once drawn, it leaves the pool.')}</Text>
        {gifts.map(gift => <View style={s.odds} key={gift.amountCentavos}>
          <Text style={s.amount}>{money(gift.amountCentavos)}</Text>
          <Text style={s.body}>{t('{count} in {total}', { count: gift.quantity, total: count })}</Text>
        </View>)}
      </View>
      <Action label={busy ? t('Starting session…') : t('Start session')} disabled={busy} onPress={() => onStart(gifts, spinsPerTurn)} />
      <Action label={t('Edit gift pool')} icon={<AppIcon name="edit" size={18} />} secondary disabled={busy} onPress={() => onReview(false)} />
    </View>;
  }
  return <View style={s.page}>
    <Title ref={heading} tabIndex={Platform.OS === 'web' ? -1 : undefined}>{t('Set up your gift pool')}</Title>
    <Text style={s.body}>{t('Enter the whole-peso amount and number of gifts you have for each denomination.')}</Text>
    <View style={s.inventory} accessibilityLiveRegion="polite">
      <View style={s.stat}>
        <Text style={s.label}>{t('Gift count')}</Text>
        <Text style={s.statValue}>{inventory ? inventory.giftCount : '—'}</Text>
      </View>
      <View style={s.stat}>
        <Text style={s.label}>{t('Total budget')}</Text>
        <Text style={s.statValue}>{inventory ? money(inventory.totalCentavos) : '—'}</Text>
      </View>
    </View>
    <View style={s.card}>
      {rows.length > 0 && <View style={s.row}>
        <Text style={[s.label, s.column]}>{t('Amount (₱)')}</Text>
        <Text style={[s.label, s.column]}>{t('Quantity')}</Text>
        <View style={s.removeSpace} />
      </View>}
      {rows.map((row, i) => <View style={s.row} key={row.id}>
        <NumberField label={t('Amount in pesos, row {row}', { row: i + 1 })} value={row.amount} onChangeText={v => update(row.id, 'amount', v)} />
        <NumberField label={t('Quantity, row {row}', { row: i + 1 })} value={row.quantity} onChangeText={v => update(row.id, 'quantity', v)} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('Remove denomination, row {row}', { row: i + 1 })}
          onFocus={() => setFocusedRemove(row.id)} onBlur={() => setFocusedRemove(null)}
          onPress={() => setRows(current => current.filter(entry => entry.id !== row.id))}
          style={({ pressed }) => [s.removeSpace, s.removeButton, pressed && s.pressed, focusedRemove === row.id && s.focus]}>
          <AppIcon name="remove" size={19} color={colors.berry} />
        </Pressable>
      </View>)}
      <Action secondary label={t('Add denomination')} icon={<AppIcon name="add" size={18} />}
        disabled={rows.length >= MAX_SESSION_DENOMINATIONS} onPress={() => {
          const id = nextId.current++;
          setRows(current => [...current, { id, amount: '', quantity: '1' }]);
        }} />
      {rows.length >= MAX_SESSION_DENOMINATIONS && <Text style={s.body}>{t('Maximum of {count} denominations reached.', { count: MAX_SESSION_DENOMINATIONS })}</Text>}
      {inventoryError && <Text accessibilityRole="alert" style={s.error}>{inventoryError}</Text>}
    </View>
    <View style={s.card}>
      <Text style={s.heading}>{t('Spins per participant')}</Text>
      <NumberField label={t('Spins per participant')} value={spinInput} onChangeText={setSpinInput} />
      {spinError && <Text accessibilityRole="alert" style={s.error}>{spinError}</Text>}
    </View>
    <Action label={t('Review gift pool')} disabled={!canReview || busy} onPress={() => onReview(true)} />
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  page: { gap: 16 },
  body: { fontSize: 16, lineHeight: 23, color: colors.muted, flexShrink: 1 },
  heading: { fontSize: 20, fontWeight: '700', color: colors.pine },
  label: { fontSize: 14, fontWeight: '700', color: colors.pine },
  card: { padding: 16, gap: 10, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18 },
  inventory: { flexDirection: 'row', flexWrap: 'wrap', padding: 16, gap: 12, backgroundColor: colors.goldWash, borderRadius: 18 },
  stat: { flexGrow: 1, gap: 4 },
  statValue: { color: colors.pine, fontWeight: '700', fontSize: 24, fontVariant: ['tabular-nums'] },
  turns: { padding: 16, gap: 4, borderRadius: 18, backgroundColor: colors.goldWash },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  column: { flex: 1 },
  input: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: 48, paddingHorizontal: 12, paddingVertical: 8,
    fontSize: 18, color: colors.pine, backgroundColor: colors.paper, borderWidth: 2, borderColor: colors.fieldBorder, borderRadius: 10 },
  focus: { borderColor: colors.pine },
  removeSpace: { width: 48 },
  removeButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 2, borderColor: 'transparent' },
  pressed: { backgroundColor: colors.goldWash },
  error: { color: colors.berry, fontSize: 15, lineHeight: 22 },
  budget: { backgroundColor: colors.brand, borderRadius: 20, padding: 20, gap: 8 },
  budgetLabel: { color: colors.cream, fontSize: 16 },
  total: { color: colors.gold, fontSize: 36, fontWeight: '700', fontVariant: ['tabular-nums'] },
  odds: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8,
    paddingTop: 9, borderTopWidth: 1, borderColor: colors.line },
  amount: { fontSize: 17, fontWeight: '600', color: colors.pine, flexShrink: 1 },
});
