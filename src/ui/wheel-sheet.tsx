import { useLayoutEffect, useRef, useState, type ComponentRef, type PropsWithChildren } from 'react';
import { useThemedStyles, type AppColors, useAppPreferences } from './app-preferences';
import {
  AccessibilityInfo, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { AppIcon } from './app-icon';

import { useDisplayFont } from './display-font';

export function SheetIconButton({ name, label, onPress, disabled = false }: {
  name: 'close' | 'remove'; label: string; onPress: () => void; disabled?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppPreferences();
  const [focused, setFocused] = useState(false);
  const color = name === 'remove' ? colors.danger : colors.pine;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    onPress={onPress} disabled={disabled} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => [styles.iconButton, focused && styles.focus, pressed && styles.pressed, disabled && styles.disabled]}>
    <AppIcon name={name} size={20} color={color} />
  </Pressable>;
}

export function WheelSheet({ title, closeLabel, testID, onClose, children, closeDisabled = false, outsideLocked = false,
  fullWindow = false }: PropsWithChildren<{
  title: string; closeLabel: string; testID: string; onClose: () => void; closeDisabled?: boolean; outsideLocked?: boolean;
  fullWindow?: boolean;
}>) {
  const styles = useThemedStyles(createStyles);
  const web = Platform.OS === 'web';
  const type = useDisplayFont();
  const heading = useRef<ComponentRef<typeof View>>(null);
  const outsideClose = useRef<(() => void) | null>(null);
  const blocked = outsideLocked || closeDisabled;
  const translateY = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  const { height } = useWindowDimensions();

  useLayoutEffect(() => {
    outsideClose.current = blocked ? null : onClose;
    if (blocked) translateY.set(0);
    return () => { outsideClose.current = null; };
  }, [blocked, onClose, translateY]);

  function dismissOutside() { outsideClose.current?.(); }

  const drag = usePanGesture({
    enabled: !blocked,
    activeOffsetY: 8,
    failOffsetX: [-18, 18],
    maxPointers: 1,
    onActivate: () => { dragStart.set(translateY.get()); },
    onUpdate: ({ translationY }) => {
      if (!reducedMotion) translateY.set(Math.max(0, dragStart.get() + translationY));
    },
    onDeactivate: ({ canceled, translationY, velocityY }) => {
      if (!blocked && !canceled && translationY > 12 && (translationY >= 72 || velocityY >= 650)) {
        if (reducedMotion) scheduleOnRN(dismissOutside);
        else translateY.set(withTiming(height, { duration: 180 }, (finished) => {
          if (finished) scheduleOnRN(dismissOutside);
        }));
      } else translateY.set(withTiming(0, { duration: 180 }));
    },
  });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.get() }] }));

  function requestClose() { if (!closeDisabled) onClose(); }

  return <Modal transparent animationType="none" testID={testID} accessibilityLabel={web ? title : undefined}
    statusBarTranslucent={fullWindow} navigationBarTranslucent={fullWindow}
    onRequestClose={requestClose} onShow={() => {
      const target = heading.current;
      if (web) target?.focus();
      else if (target) AccessibilityInfo.sendAccessibilityEvent?.(target, 'focus');
    }}>
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaView pointerEvents="box-none" style={[styles.root, styles.foreground]} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.frame}>
          <Animated.View role={web ? undefined : 'dialog'} accessibilityViewIsModal accessibilityLabel={web ? undefined : title}
            onAccessibilityEscape={requestClose} style={[styles.sheet, slide]}>
            <SafeAreaView edges={['bottom']} style={styles.safe}>
              <GestureDetector gesture={drag} touchAction={blocked ? 'auto' : 'none'}>
                <View style={styles.grabArea} collapsable={false}>
                  <View style={[styles.grabBar, blocked && styles.disabled]} />
                </View>
              </GestureDetector>
              <View style={styles.header}>
                <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={title}
                  tabIndex={web ? -1 : undefined} style={styles.heading}>
                  <Text style={[styles.title, type]}>{title}</Text>
                </View>
                <SheetIconButton name="close" label={closeLabel} onPress={requestClose} disabled={closeDisabled} />
              </View>
              <ScrollView key={title} bounces={false} keyboardShouldPersistTaps="handled"
                style={styles.scroll} contentContainerStyle={styles.content}>
                {children}
              </ScrollView>
            </SafeAreaView>
          </Animated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
      <Pressable testID={`${testID}-scrim`} style={[StyleSheet.absoluteFill, styles.scrim]} onPress={dismissOutside}
        disabled={blocked} accessible={false} focusable={false} tabIndex={-1} importantForAccessibility="no" />
    </GestureHandlerRootView>
  </Modal>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  root: { flex: 1 },
  foreground: { zIndex: 1 },
  scrim: { backgroundColor: '#101f19a8' },
  frame: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '94%', backgroundColor: colors.sheet, borderTopLeftRadius: 28,
    borderTopRightRadius: 28, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  safe: { flexShrink: 1 },
  grabArea: { height: 33, alignItems: 'center', justifyContent: 'center' },
  grabBar: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.muted },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, marginBottom: 12 },
  heading: { flex: 1 },
  title: { fontSize: 31, color: colors.pine },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 20, gap: 12 },
  iconButton: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  focus: { borderWidth: 2, borderColor: colors.pine },
  pressed: { backgroundColor: colors.goldWash },
  disabled: { opacity: 0.48 },
});
