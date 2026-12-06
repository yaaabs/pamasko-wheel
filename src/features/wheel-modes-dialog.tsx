import { useEffect, useState } from 'react';
import { useThemedStyles, type AppColors, useAppPreferences } from '../ui/app-preferences';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SessionSnapshot } from '../domain/session';
import { AppIcon } from '../ui/app-icon';

import { WheelSheet } from '../ui/wheel-sheet';

export default function WheelModesDialog({ disabled, onClose, readBudgetedSession, onBudgeted, onHistory, onTutorial }: {
  disabled: boolean;
  onClose: () => void;
  readBudgetedSession?: () => Promise<SessionSnapshot | null>;
  onBudgeted: (sessionId?: string) => void;
  onHistory: () => void;
  onTutorial?: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors, t } = useAppPreferences();
  const [active, setActive] = useState<SessionSnapshot | null>();
  const loading = !!readBudgetedSession && active === undefined;
  useEffect(() => {
    if (!readBudgetedSession) return;
    let open = true;
    readBudgetedSession().then((session) => {
      if (open) setActive(session);
    }, () => {
      if (open) setActive(null);
    });
    return () => { open = false; };
  }, [readBudgetedSession]);

  const budgetedDescription = loading ? t('Loading…') : active?.pendingDraw ? t('A result is ready to reveal.') :
    active ? t('Budgeted mode') : t('Set fixed prize quantities and take turns.');
  return <WheelSheet title={t('Wheel modes')} closeLabel={t('Close wheel modes')}
    testID="wheel-modes-dialog" onClose={onClose} fullWindow>
    <View style={[styles.row, styles.current]}>
      <View style={[styles.icon, styles.currentIcon]}><AppIcon name="random" color={colors.gold} /></View>
      <View style={styles.copy}>
        <View style={styles.titleLine}>
          <Text style={styles.currentTitle}>{t('Random')}</Text>
          <Text style={styles.currentNote}>{t('Current mode')}</Text>
        </View>
        <Text style={[styles.description, styles.currentDescription]}>{t('Prizes stay eligible until you remove them.')}</Text>
      </View>
      <AppIcon name="check" color={colors.gold} size={19} />
    </View>
    <ModeAction icon="budget" label={t(active ? 'Resume session' : 'Budgeted mode')} description={budgetedDescription}
      disabled={disabled || loading} busy={loading} onPress={() => onBudgeted(active?.id)} />
    {onTutorial && <ModeAction icon="info" label={t('Show me around')} description={t('Take a quick tour of the wheel.')}
      disabled={disabled} onPress={onTutorial} />}
    <ModeAction icon="history" label={t('Session history')} disabled={disabled} onPress={onHistory} />
  </WheelSheet>;
}

function ModeAction({ icon, label, description, disabled, busy, onPress }: {
  icon: 'budget' | 'history' | 'info'; label: string; description?: string; disabled: boolean; busy?: boolean; onPress: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppPreferences();
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={description}
    accessibilityState={{ disabled, busy }} disabled={disabled} onPress={onPress}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => [styles.row, styles.option, icon === 'history' && styles.history,
      pressed && styles.pressed, focused && styles.focus, disabled && styles.disabled]}>
    <View style={[styles.icon, icon === 'budget' && styles.budgetIcon]}>
      <AppIcon name={icon} color={icon === 'budget' ? colors.berry : colors.pine} />
    </View>
    <View style={styles.copy}>
      <Text style={styles.optionTitle}>{label}</Text>
      {!!description && <Text style={styles.description}>{description}</Text>}
    </View>
    <AppIcon name="next" color={colors.pine} size={18} />
  </Pressable>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 60,
    borderRadius: 17, borderWidth: 2 },
  current: { backgroundColor: colors.brand, borderColor: colors.brand },
  icon: { backgroundColor: colors.surface, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  currentIcon: { backgroundColor: '#ffffff14' },
  budgetIcon: { backgroundColor: colors.goldWash },
  copy: { flex: 1, gap: 4 },
  titleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  option: { backgroundColor: colors.surface, borderColor: colors.line },
  history: { backgroundColor: 'transparent', borderColor: 'transparent' },
  optionTitle: { color: colors.pine, fontSize: 17, fontWeight: '700' },
  currentTitle: { color: colors.cream, fontSize: 17, fontWeight: '800' },
  currentNote: { color: colors.gold, backgroundColor: '#ffffff14', fontSize: 12, fontWeight: '700',
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7, overflow: 'hidden' },
  description: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  currentDescription: { color: colors.cream },
  pressed: { backgroundColor: colors.goldWash },
  focus: { borderColor: colors.pine },
  disabled: { opacity: 0.48 },
});
