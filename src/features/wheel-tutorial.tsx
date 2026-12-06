import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { useThemedStyles, type AppColors, useAppPreferences } from '../ui/app-preferences';
import { AccessibilityInfo, BackHandler, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { Action, body } from '../ui/common';
import { useDisplayFont } from '../ui/display-font';

export const tutorialSteps = [
  { target: 'spin', title: 'Spin the wheel', description: 'Tap Spin or flick the wheel to draw a prize.' },
  { target: 'edit', title: 'Edit prizes', description: 'Add or edit prizes, remove them, or restore removed prizes to the Random wheel.' },
  { target: 'modes', title: 'Choose a mode', description: 'In Random, each eligible entry has the same chance. In Budgeted, set a fixed prize inventory and take turns. Each prize’s odds follow its remaining quantity.' },
] as const;

export type TutorialTarget = typeof tutorialSteps[number]['target'];
type Bounds = { x: number; y: number; width: number; height: number };
const gutter = 16;
const spotlightPadding = 4;

export default function WheelTutorial({ step, target, scrollViewport, scrollOffset, layoutVersion, onBack, onNext, onSkip, onDismiss }: {
  step: number;
  target: RefObject<ComponentRef<typeof View> | null>;
  scrollViewport?: RefObject<ComponentRef<typeof ScrollView> | null>;
  scrollOffset: RefObject<number>;
  layoutVersion: number;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  onDismiss: () => void;
}) {
  const { t } = useAppPreferences();
  const styles = useThemedStyles(createStyles);
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const type = useDisplayFont();
  const frame = useRef<ComponentRef<typeof View>>(null);
  const heading = useRef<ComponentRef<typeof View>>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [spot, setSpot] = useState<(Bounds & { layoutKey: string }) | null>(null);
  const [screenReader, setScreenReader] = useState(Platform.OS !== 'web');
  const copy = tutorialSteps[step];
  const last = step === tutorialSteps.length - 1;
  const title = t(copy.title);
  const progress = t('{step} of {total}', { step: step + 1, total: tutorialSteps.length });

  // The stage already starts below the navigation header and the top safe area.
  const safeTop = gutter;
  const safeBottom = size.height - insets.bottom - gutter;
  const layoutKey = `${step}/${layoutVersion}/${size.width}/${size.height}/${width}/${height}/${fontScale}/${insets.left}/${insets.right}/${insets.bottom}`;

  useEffect(() => {
    // React Native Web reports true even when no screen reader is running.
    if (Platform.OS === 'web') return;
    let awaitingInitialValue = true;
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', enabled => {
      awaitingInitialValue = false;
      setScreenReader(enabled);
    });
    AccessibilityInfo.isScreenReaderEnabled().then(enabled => {
      if (awaitingInitialValue) setScreenReader(enabled);
    }, () => { /* Keep the readable panel when accessibility state is unavailable. */ });
    return () => {
      awaitingInitialValue = false;
      subscription.remove();
    };
  }, []);

  useLayoutEffect(() => {
    if (!size.width || !size.height || screenReader) return;
    let active = true;
    // Both refs are in the same native window. Wait for the stage and scroll view to lay out.
    const frameRequest = requestAnimationFrame(() => {
      frame.current?.measureInWindow((frameX, frameY) => {
        target.current?.measureInWindow((targetX, targetY, targetWidth, targetHeight) => {
          const x = targetX - frameX - spotlightPadding;
          const y = targetY - frameY - spotlightPadding;
          const spotWidth = targetWidth + spotlightPadding * 2;
          const spotHeight = targetHeight + spotlightPadding * 2;
          if (!(targetWidth > 0 && targetHeight > 0)) return;
          const showSpot = () => {
            if (active && x >= insets.left && x + spotWidth <= size.width - insets.right &&
                y >= safeTop && y + spotHeight <= safeBottom) setSpot({ x, y, width: spotWidth, height: spotHeight, layoutKey });
          };
          if (!scrollViewport) showSpot();
          else scrollViewport.current?.getNativeScrollRef()?.measureInWindow((left, top, scrollWidth, scrollHeight) => {
            if (!active || targetX < left || targetX + targetWidth > left + scrollWidth || targetHeight > scrollHeight) return;
            const visibleTop = Math.max(top, frameY + safeTop + spotlightPadding);
            const visibleBottom = Math.min(top + scrollHeight, frameY + safeBottom - spotlightPadding);
            if (targetHeight > visibleBottom - visibleTop) return;
            if (targetY >= visibleTop && targetY + targetHeight <= visibleBottom) {
              showSpot();
              return;
            }
            const shift = targetY < visibleTop ? targetY - visibleTop : targetY + targetHeight - visibleBottom;
            const nextOffset = Math.max(0, scrollOffset.current + shift);
            if (Math.abs(nextOffset - scrollOffset.current) >= 1) {
              scrollViewport.current?.scrollTo({ y: nextOffset, animated: false });
            }
          });
        });
      });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frameRequest);
    };
  }, [insets.left, insets.right, layoutKey, safeBottom, safeTop, screenReader, scrollOffset, scrollViewport, size.height, size.width, target]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          onDismiss();
          return;
        }
        if (event.key !== 'Tab') return;
        const dialog = frame.current as unknown as HTMLElement | null;
        const buttons = Array.from(dialog?.querySelectorAll<HTMLElement>('[role="button"]') ?? []);
        const current = buttons.findIndex(button => button === document.activeElement);
        const next = event.shiftKey ? current - 1 : current + 1;
        if (current >= 0 && next >= 0 && next < buttons.length) return;
        event.preventDefault();
        (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
      };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismiss();
      return true;
    });
    return () => subscription.remove();
  }, [onDismiss]);

  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => {
      const element = heading.current;
      if (Platform.OS === 'web') element?.focus();
      else if (element) AccessibilityInfo.sendAccessibilityEvent(element, 'focus');
    });
    return () => cancelAnimationFrame(id);
  }, [step]);

  const anchor = spot?.layoutKey === layoutKey && !screenReader ? spot : null;
  const spaceAbove = anchor ? anchor.y - safeTop - gutter : 0;
  const spaceBelow = anchor ? safeBottom - anchor.y - anchor.height - gutter : 0;
  const highlight = Math.max(spaceAbove, spaceBelow) >= 88 + 32 * fontScale ? anchor : null;
  const anchoredAbove = spaceAbove >= spaceBelow;
  const top = highlight && !anchoredAbove ? highlight.y + highlight.height + gutter : safeTop;
  const bottom = highlight && anchoredAbove ? size.height - highlight.y + gutter : insets.bottom + gutter;

  return <View ref={frame} testID="wheel-tutorial" collapsable={false} style={styles.frame}
    onLayout={({ nativeEvent: { layout } }) => {
      setSize(previous => previous.width === layout.width && previous.height === layout.height ? previous :
        { width: layout.width, height: layout.height });
    }} accessibilityViewIsModal role="dialog" aria-modal accessibilityLabel={t('How to play')} onAccessibilityEscape={onDismiss}>
    {highlight ? <Spotlight {...highlight} frameWidth={size.width} frameHeight={size.height} /> :
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scrim]} />}
    <View pointerEvents="box-none" style={[styles.position,
      { top, bottom, left: insets.left + gutter, right: insets.right + gutter },
      highlight && (anchoredAbove ? styles.above : styles.below)]}>
      <ScrollView key={step} style={styles.card} contentContainerStyle={styles.cardContent} bounces={false}>
        <View ref={heading} accessible accessibilityRole="header"
          accessibilityLabel={`${title}, ${progress}`}
          tabIndex={Platform.OS === 'web' ? -1 : undefined}>
          <Text style={styles.progress}>{progress}</Text>
          <Text style={[styles.title, type]}>{title}</Text>
        </View>
        <Text style={styles.description}>{t(copy.description)}</Text>
        <View style={styles.actions}>
          <Action secondary label={t('Skip')} onPress={onSkip} />
          {step > 0 && <Action secondary label={t('Back')} onPress={onBack} />}
          <Action tone="gold" label={last ? t('Done') : t('Next')} onPress={onNext} />
        </View>
      </ScrollView>
    </View>
  </View>;
}

function Spotlight({ x, y, width, height, frameWidth, frameHeight }: Bounds & { frameWidth: number; frameHeight: number }) {
  const { colors } = useAppPreferences();
  const r = 16;
  const right = x + width;
  const bottom = y + height;
  const cutout = `M${x + r} ${y} H${right - r} Q${right} ${y} ${right} ${y + r} V${bottom - r}
    Q${right} ${bottom} ${right - r} ${bottom} H${x + r} Q${x} ${bottom} ${x} ${bottom - r}
    V${y + r} Q${x} ${y} ${x + r} ${y} Z`;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill} aria-hidden>
    <Svg width={frameWidth} height={frameHeight}>
      <Path d={`M0 0 H${frameWidth} V${frameHeight} H0 Z ${cutout}`} fill={scrim} fillRule="evenodd" />
      <Rect testID="tutorial-spotlight" x={x} y={y} width={width} height={height} rx={r}
        fill="none" stroke={colors.gold} strokeWidth={2} />
    </Svg>
  </View>;
}

const scrim = '#101f19c9';
const createStyles = (colors: AppColors) => StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, zIndex: 1 },
  scrim: { backgroundColor: scrim },
  position: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  above: { justifyContent: 'flex-end' },
  below: { justifyContent: 'flex-start' },
  card: { flexGrow: 0, flexShrink: 1, width: '100%', maxWidth: 440, backgroundColor: colors.paper,
    borderRadius: 22, borderWidth: 1, borderColor: colors.line },
  cardContent: { padding: 20, gap: 12 },
  progress: { color: colors.muted, fontSize: 14, fontWeight: '700', marginBottom: 4 },
  title: { color: colors.pine, fontSize: 29 },
  description: { ...body, color: colors.pine },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
});
