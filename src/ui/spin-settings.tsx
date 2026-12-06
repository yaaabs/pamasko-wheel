import { router, useFocusEffect } from 'expo-router';
import { useThemedStyles, type AppColors, useAppPreferences } from './app-preferences';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { spinDurationMs } from '../features/wheel-spin-motion';
import { AppIcon } from './app-icon';
import { SettingsChoices } from './settings-list';

import { SoundToggle, useSpinSettings } from './wheel-sound';

export function useSpinSettingsLock(locked: boolean) {
  const { lockSettings } = useSpinSettings();
  useFocusEffect(useCallback(() => {
    if (!locked) return;
    lockSettings(true);
    return () => lockSettings(false);
  }, [locked, lockSettings]));
}

export function SpinHeaderControls() {
  const { t } = useAppPreferences();
  const styles = useThemedStyles(createStyles);
  const { settingsLocked } = useSpinSettings();
  return <View style={styles.header}>
    <SoundToggle />
    <Pressable accessibilityRole="button" accessibilityLabel={t('Settings')} disabled={settingsLocked}
      accessibilityState={{ disabled: settingsLocked }} onPress={() => router.push('/settings')}
      style={({ pressed }) => [styles.headerButton, (settingsLocked || pressed) && styles.pressed]}>
      <AppIcon name="settings" size={22} />
    </Pressable>
  </View>;
}

const speedChoices = [
  { value: 'showtime', label: 'Showtime' },
  { value: 'classic', label: 'Classic' },
  { value: 'quick', label: 'Quick' },
] as const;

export function SpinSettingsControls() {
  const { t } = useAppPreferences();
  const { preferences, update } = useSpinSettings();
  return <>
    <SettingsChoices label={t('Spin speed')} value={preferences.speed} onChange={speed => update({ speed })}
      choices={speedChoices.map(({ value, label }) => ({
        id: value, label: t(label), detail: t('{seconds} sec', { seconds: spinDurationMs[value] / 1000 }),
      }))} />
    <SettingsSwitch label={t('Wheel sound')} value={preferences.sound} onChange={sound => update({ sound })} />
    <SettingsSwitch label={t('Winner vibration')} value={preferences.vibration} onChange={vibration => update({ vibration })} />
  </>;
}

function SettingsSwitch({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppPreferences();
  return <View style={styles.switchRow}>
    <Text aria-hidden style={styles.choiceTitle}>{label}</Text>
    <Switch accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} aria-checked={value}
      value={value} onValueChange={onChange} thumbColor={colors.cream} hitSlop={10}
      trackColor={{ false: colors.line, true: colors.pine }} />
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  headerButton: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  pressed: { opacity: 0.72 },
  choiceTitle: { color: colors.pine, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 50,
    gap: 12, paddingHorizontal: 15, paddingVertical: 8, backgroundColor: colors.sheet },
});
