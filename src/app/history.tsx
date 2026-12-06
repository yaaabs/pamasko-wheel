import { useCallback, useState } from 'react';
import { useAppPreferences, useThemedStyles, type AppColors } from '../ui/app-preferences';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '../ui/app-icon';
import { Action, money, Page, Title, useBodyStyle } from '../ui/common';
import { LoadState } from '../ui/load-state';
import { useStore } from '../ui/store-context';
import { useFocusedData } from '../ui/use-focused-data';

const pageSize = 10;

export default function History() {
  const { locale, t } = useAppPreferences();
  const styles = useThemedStyles(createStyles);
  const body = useBodyStyle();
  const store = useStore();
  const [cursors, setCursors] = useState<string[]>([]);
  const [focusedRow, setFocusedRow] = useState<string | null>(null);
  const before = cursors.at(-1);
  const state = useFocusedData(useCallback(() => store.listSessions({ before, limit: pageSize + 1 }), [store, before]));
  const rows = state.data?.value;
  return <Page key={cursors.length}><Title>{t('Session history')}</Title>
    {state.error || !rows ? <LoadState {...state} /> : <>
      {rows.length === 0 && <View style={styles.empty}>
        <AppIcon name="history" size={26} />
        <Text style={body}>{before ? t('No more saved gift wheels.') : t('Your saved gift wheels will appear here.')}</Text>
      </View>}
      {rows.slice(0, pageSize).map((session) => {
        const active = session.status === 'active';
        const status = active ? t('In progress') : session.status === 'completed' ? t('Completed') : t('Ended early');
        const date = new Date(session.createdAtMs).toLocaleString(locale === 'fil' ? 'fil-PH' : undefined);
        const awarded = t('{count} awarded · {amount}', { count: session.drawCount, amount: money(session.awardedCentavos) });
        const pending = session.pendingDraw ? t('A result is ready to reveal.') : undefined;
        const label = active ? t('Resume session') : t('View summary');
        return <Pressable key={session.id} accessibilityRole="button" accessibilityLabel={label}
          accessibilityHint={[status, date, awarded, pending].filter(Boolean).join('. ')}
          accessibilityState={{ disabled: state.busy }} disabled={state.busy}
          onFocus={() => setFocusedRow(session.id)} onBlur={() => setFocusedRow(null)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed, focusedRow === session.id && styles.focus]}
          onPress={() => router.push({ pathname: '/session', params: { id: session.id } })}>
          <View style={styles.rowContent}>
            <Text style={[styles.status, session.status === 'abandoned' && styles.ended]}>{status}</Text>
            <Text style={styles.date}>{date}</Text>
            <Text style={body}>{awarded}</Text>
            {pending && <Text style={body}>{pending}</Text>}
            <Text style={styles.action}>{label}</Text>
          </View>
          <AppIcon name="next" size={19} />
        </Pressable>;
      })}
    </>}
    {cursors.length > 0 && <Action secondary label={t('Newer sessions')} disabled={state.busy} onPress={() => setCursors(cursors.slice(0, -1))} />}
    {!state.error && rows && rows.length > pageSize &&
      <Action secondary label={t('Older sessions')} disabled={state.busy} onPress={() => setCursors([...cursors, rows[pageSize - 1].id])} />}
  </Page>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderColor: colors.line,
    backgroundColor: colors.surface, borderRadius: 18, padding: 16, gap: 12 },
  rowContent: { flex: 1, gap: 4 },
  empty: { padding: 18, gap: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.goldWash },
  focus: { borderColor: colors.pine },
  status: { color: colors.pine, fontSize: 19, fontWeight: '700' },
  ended: { color: colors.berry },
  date: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  action: { color: colors.pine, fontSize: 15, lineHeight: 21, fontWeight: '700' },
});
