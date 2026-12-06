import { createAudioPlayer, preload, useAudioPlayer } from 'expo-audio';
import { useThemedStyles, type AppColors, useAppPreferences } from './app-preferences';
import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Vibration } from 'react-native';

import { defaultSpinSpeed, type SpinSpeed } from '../features/wheel-spin-motion';
import { spinPreferencesStorage } from '../storage/spin-preferences';
import { AppIcon } from './app-icon';


const preferenceKey = 'wheel-spin-preferences';
const tickSound = require('../../assets/sounds/wheel-tick.wav');
const winnerSound = require('../../assets/sounds/winner-applause.wav');
const maxTickAgeMs = 70;
const minSoundIntervalMs = 40;
const winnerVibrationMs = 100;

type SpinPreferences = { speed: SpinSpeed; sound: boolean; vibration: boolean };
type WheelTick = (emittedAt?: number) => void;

const defaults: SpinPreferences = { speed: defaultSpinSpeed, sound: false, vibration: true };
const SpinFeedback = createContext<{
  preferences: SpinPreferences;
  update: (change: Partial<SpinPreferences>) => void;
  settingsLocked: boolean;
  lockSettings: (locked: boolean) => void;
  tick?: WheelTick;
}>({ preferences: defaults, update: () => {}, settingsLocked: false, lockSettings: () => {} });

function readPreferences(): SpinPreferences {
  try {
    const saved = JSON.parse(spinPreferencesStorage.getItem(preferenceKey) ?? '{}') as Partial<SpinPreferences> | null;
    const speed = saved?.speed;
    return {
      speed: speed === 'classic' || speed === 'quick' || speed === 'showtime' ? speed : defaults.speed,
      sound: typeof saved?.sound === 'boolean' ? saved.sound : defaults.sound,
      vibration: typeof saved?.vibration === 'boolean' ? saved.vibration : defaults.vibration,
    };
  } catch {
    return defaults;
  }
}

async function vibrateWinner() {
  try {
    if (Platform.OS === 'android') {
      Vibration.vibrate(winnerVibrationMs);
    } else if (Platform.OS === 'ios') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  } catch { /* Haptics are optional system feedback. */ }
}

export function SoundProvider({ children }: PropsWithChildren) {
  const [preferences, setPreferences] = useState(readPreferences);
  const [settingsLocked, lockSettings] = useState(false);
  const current = useRef(preferences);
  const playTick = useRef<(emittedAt: number) => void>(undefined);

  const update = useCallback((change: Partial<SpinPreferences>) => {
    const next = { ...current.current, ...change };
    current.current = next;
    setPreferences(next);
    try { spinPreferencesStorage.setItem(preferenceKey, JSON.stringify(next)); } catch { /* Keep the choice for this run. */ }
  }, []);

  useEffect(() => {
    if (!preferences.sound) return;
    try { void Promise.resolve(preload(winnerSound)).catch(() => {}); } catch { /* Loading can retry at reveal. */ }
    try {
      const player = createAudioPlayer(tickSound);
      let active = true;
      let seeking = false;
      let lastSound = -Infinity;
      playTick.current = async emittedAt => {
        if (!active || seeking || performance.now() - lastSound < minSoundIntervalMs) return;
        try {
          // Android reports an ended clip as loaded in its status, even when isLoaded is false.
          const status = player.currentStatus;
          const loaded = Platform.OS === 'web' ? player.isLoaded : status.isLoaded;
          if (!loaded || status.playing || status.isBuffering) return;
          seeking = true;
          if (status.currentTime > 0) await player.seekTo(0, 0, 0);
          if (!active || !current.current.sound || AppState.currentState !== 'active' ||
            Date.now() - emittedAt > maxTickAgeMs) return;
          player.play();
          lastSound = performance.now();
        } catch { /* Drop this tick if playback is unavailable. */ }
        finally { seeking = false; }
      };
      return () => {
        active = false;
        playTick.current = undefined;
        try { player.remove(); } catch { /* Playback was already released. */ }
      };
    } catch { /* The wheel can run without an audio player. */ }
  }, [preferences.sound]);

  const tick = useCallback<WheelTick>((emittedAt = Date.now()) => {
    if (AppState.currentState !== 'active' || Date.now() - emittedAt > maxTickAgeMs) return;
    if (current.current.sound) playTick.current?.(emittedAt);
  }, []);

  return <SpinFeedback.Provider value={{ preferences, update, settingsLocked, lockSettings,
    tick: preferences.sound ? tick : undefined }}>
    {children}
  </SpinFeedback.Provider>;
}

export function useSpinSpeed() {
  return useContext(SpinFeedback).preferences.speed;
}

export function useWheelTick() {
  return useContext(SpinFeedback).tick;
}

export function useSpinSettings() {
  return useContext(SpinFeedback);
}

export function SoundToggle() {
  const styles = useThemedStyles(createStyles);
  const { colors, t } = useAppPreferences();
  const { preferences: { sound }, update } = useContext(SpinFeedback);
  return <Pressable accessibilityRole="switch" accessibilityLabel={t('Wheel sound')}
    accessibilityState={{ checked: sound }} aria-checked={sound} onPress={() => update({ sound: !sound })}
    style={({ pressed }) => [styles.toggle, sound && styles.enabled, pressed && styles.pressed]}>
    <AppIcon name={sound ? 'sound' : 'muted'} size={22} color={sound ? colors.pine : colors.muted} />
  </Pressable>;
}

export function WheelSound(_: { cue: 'prize' }) {
  const { preferences } = useContext(SpinFeedback);
  const [feedback] = useState(() => ({ ...preferences, foreground: AppState.currentState === 'active' }));
  const vibrated = useRef(false);
  useEffect(() => {
    if (vibrated.current || !feedback.foreground || AppState.currentState !== 'active' || !feedback.vibration) return;
    vibrated.current = true;
    void vibrateWinner();
  }, [feedback]);
  return feedback.foreground && feedback.sound ? <WinnerApplause /> : null;
}

function WinnerApplause() {
  const player = useAudioPlayer(winnerSound);
  const played = useRef(false);
  useEffect(() => {
    if (played.current || AppState.currentState !== 'active') return;
    played.current = true;
    try { player.play(); } catch { /* A sound error never interrupts the reveal. */ }
  }, [player]);
  return null;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  toggle: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  enabled: { backgroundColor: colors.goldWash },
  pressed: { opacity: 0.72 },
});
