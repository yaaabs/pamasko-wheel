import { useEffect, useRef, type ComponentRef, type PropsWithChildren, type ReactNode, type Ref } from 'react';
import { AccessibilityInfo, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type AccessibilityState, type ScrollViewProps } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppPreferences, useThemedStyles, type AppColors } from './app-preferences';
import { useDisplayFont } from './display-font';

export function money(cents: number) {
  const whole = Math.floor(cents / 100).toLocaleString('en-US');
  const fraction = cents % 100;
  return '₱' + whole + (fraction ? '.' + String(fraction).padStart(2, '0') : '');
}

export function Page({ children, formStep }: PropsWithChildren<{ formStep?: 'edit' | 'review' }>) {
  const styles = useThemedStyles(createStyles);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (formStep) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [formStep]);
  return <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.safe}>
    <ScrollView ref={scroll} automaticallyAdjustKeyboardInsets={!!formStep}
      keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
      <View style={styles.content}>{children}</View>
    </ScrollView>
  </SafeAreaView>;
}

export function Title({ children, ref, tabIndex }: PropsWithChildren<{
  ref?: React.Ref<ComponentRef<typeof Text>>; tabIndex?: -1;
}>) {
  const styles = useThemedStyles(createStyles);
  const type = useDisplayFont();
  return <Text ref={ref} tabIndex={tabIndex} accessible={ref ? true : undefined}
    accessibilityRole="header" style={[styles.title, type]}>{children}</Text>;
}

export function focusElement(target: ComponentRef<typeof Text> | ComponentRef<typeof Pressable> | null) {
  if (!target) return;
  if (Platform.OS === 'web') target.focus();
  else AccessibilityInfo.sendAccessibilityEvent?.(target, 'focus');
}

export function useWheelDiameter() {
  const { width, height, fontScale } = useWindowDimensions();
  const { top, bottom, left, right } = useSafeAreaInsets();
  return Math.floor(Math.min(348, width - left - right - 32,
    Math.max(100, height - top - bottom - 252 - 100 * Math.max(0, fontScale - 1))));
}

export function useCompactWheelStage() {
  const { height, fontScale } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  return height - top - bottom < 560 || fontScale > 1.3;
}

export function WheelStage({ face, legend, controls, caption, details, modalVisible = false, detailsRef, onDetailsLayout,
  onDetailsScroll, detailsLocked = false }: {
  face: ReactNode; legend: ReactNode; controls: ReactNode; caption?: ReactNode;
  details?: ReactNode; modalVisible?: boolean;
  detailsRef?: Ref<ComponentRef<typeof ScrollView>>; onDetailsLayout?: () => void;
  onDetailsScroll?: ScrollViewProps['onScroll']; detailsLocked?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const compact = useCompactWheelStage();
  const stageControls = <View style={styles.stageControls}>{caption}{face}{controls}</View>;
  return <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.safe} aria-hidden={modalVisible || undefined}
    accessibilityElementsHidden={modalVisible} importantForAccessibility={modalVisible ? 'no-hide-descendants' : 'auto'}>
    <View style={styles.stage}>
      {!compact && stageControls}
      <ScrollView ref={detailsRef} style={styles.stageScroll} keyboardShouldPersistTaps="handled"
        scrollEnabled={!detailsLocked} onLayout={onDetailsLayout} onScroll={onDetailsScroll}
        removeClippedSubviews={detailsLocked ? false : undefined}
        scrollEventThrottle={onDetailsScroll ? 16 : undefined}
        contentContainerStyle={compact ? undefined : styles.stageDetails}>
        {compact ? <>{stageControls}<View style={styles.stageDetails}>{details}{legend}</View></> : <>{details}{legend}</>}
      </ScrollView>
    </View>
  </SafeAreaView>;
}

export function Action({ label, onPress, disabled = false, secondary = false, tone, icon, ref, accessibilityLabel, accessibilityState, fill = false }: {
  label: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
  ref?: React.Ref<ComponentRef<typeof Pressable>>;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  tone?: 'gold' | 'berry' | 'danger';
  icon?: ReactNode;
  fill?: boolean;
}) {
  const { colors } = useAppPreferences();
  const styles = useThemedStyles(createStyles);
  return <Pressable ref={ref} accessibilityLabel={accessibilityLabel} accessibilityRole="button" accessibilityState={{ ...accessibilityState, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, secondary && styles.secondary, tone === 'gold' && styles.gold,
      tone === 'berry' && styles.berry, tone === 'danger' && styles.danger, fill && styles.fill,
      { opacity: disabled && !accessibilityState?.busy ? 0.45 : pressed ? 0.78 : 1 }]}>
    {icon}
    <Text style={[styles.label, secondary && { color: colors.pine }, tone === 'gold' && { color: colors.onGold },
      tone === 'berry' && { color: colors.berry }, tone === 'danger' && { color: colors.danger }]}>{label}</Text>
  </Pressable>;
}

export const body = { fontSize: 17, lineHeight: 25 } as const;

export function useBodyStyle() {
  const { colors } = useAppPreferences();
  return { ...body, color: colors.pine };
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { alignItems: 'center', flexGrow: 1 },
  content: { width: '100%', maxWidth: 580, padding: 20, paddingBottom: 40, gap: 16 },
  title: { fontSize: 34, color: colors.pine },
  stage: { flex: 1, width: '100%', maxWidth: 580, alignSelf: 'center' },
  stageControls: { gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  stageScroll: { flex: 1, minHeight: 48 },
  stageDetails: { gap: 12, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 20 },
  fill: { flex: 1 },
  button: { flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', minHeight: 50, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.button, borderRadius: 14, borderWidth: 1, borderColor: colors.buttonBorder },
  secondary: { backgroundColor: colors.surface, borderColor: colors.line },
  gold: { backgroundColor: '#F4CB75', borderColor: '#F4CB75' },
  berry: { backgroundColor: colors.berryWash, borderColor: colors.berryWash },
  danger: { backgroundColor: 'transparent', borderColor: colors.danger },
  label: { flexShrink: 1, fontSize: 17, fontWeight: '700', color: colors.cream, textAlign: 'center' },
});
