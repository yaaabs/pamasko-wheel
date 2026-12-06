import { useEffect, useRef, type ComponentRef } from 'react';
import { useAppPreferences, useThemedStyles, type AppColors, lightColors } from '../ui/app-preferences';
import { AccessibilityInfo, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '../ui/app-icon';
import { Action, money } from '../ui/common';
import { useDisplayFont } from '../ui/display-font';
import { WheelSound } from '../ui/wheel-sound';

const confettiColors = [lightColors.gold, '#F28A99', '#81C9AC', lightColors.cream, '#9CC7DF'];
const piecesPerWave = 18;

function ConfettiPiece({ progress, index, width, height }: {
  progress: SharedValue<number>; index: number; width: number; height: number;
}) {
  const wave = Math.floor(index / piecesPerWave);
  const lane = index % piecesPerWave;
  const startX = width * (lane + (wave ? 0.65 : 0.3)) / piecesPerWave;
  const delay = wave * 0.27 + (index % 5) * 0.034;
  const drift = index % 2 === 0 ? 24 : -24;
  const spin = (index % 2 === 0 ? 1 : -1) * (210 + (index % 4) * 90);
  const animation = useAnimatedStyle(() => {
    const time = Math.min(1, Math.max(0, (progress.get() - delay) / 0.55));
    return {
      opacity: Math.min(time * 12, (1 - time) * 6, 0.85),
      transform: [
        { translateX: startX + Math.sin(time * Math.PI * 2) * drift },
        { translateY: -16 + (height + 32) * time },
        { rotate: `${spin * time}deg` },
      ],
    };
  });
  return <Animated.View style={[styles.piece, {
    height: index % 3 === 0 ? 6 : 11,
    borderRadius: index % 3 === 0 ? 3 : 1,
    backgroundColor: confettiColors[index % confettiColors.length],
  }, animation]} />;
}

function Confetti({ width, height }: { width: number; height: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(1, { duration: 3900, easing: Easing.linear }));
    return () => cancelAnimation(progress);
  }, [progress]);
  return <View testID="winner-confetti" pointerEvents="none" aria-hidden style={styles.confetti}>
    {Array.from({ length: piecesPerWave * 2 }, (_, index) => <ConfettiPiece key={index}
      index={index} width={width} height={height} progress={progress} />)}
  </View>;
}

export default function PrizeDialog({ amountCentavos, busy, primaryLabel, onPrimary, onBack, onRemove,
  celebrate, newResult = false, error, onReload }: {
  amountCentavos: number; busy: boolean; primaryLabel: string; onPrimary: () => void;
  onBack?: () => void;
  onRemove?: () => void; celebrate: boolean;
  newResult?: boolean;
  error?: string | null; onReload?: () => void;
}) {
  const { colors, t } = useAppPreferences();
  const themed = useThemedStyles(createStyles);
  const winner = useRef<ComponentRef<typeof View>>(null);
  const type = useDisplayFont();
  const { width, height, fontScale } = useWindowDimensions();
  const amount = money(amountCentavos);
  const cardWidth = Math.min(width - 32, 384);
  // Leave room for increased display text and longer peso values inside the reveal.
  const amountFontSize = Math.min(58, Math.max(16,
    (cardWidth - 42) / (amount.length * 0.62 * Math.max(1.5, fontScale))));
  const resultLabel = t('Your pamasko! {amount}', { amount });
  const web = Platform.OS === 'web';
  const disabled = busy || !!error;
  const dismiss = () => { if (!disabled) (onBack ?? onPrimary)(); };

  return <Modal testID="prize-dialog" transparent statusBarTranslucent navigationBarTranslucent
    accessibilityLabel={web ? resultLabel : undefined} animationType="none" onRequestClose={dismiss} onShow={() => {
    if (web) winner.current?.focus();
    else if (winner.current) AccessibilityInfo.sendAccessibilityEvent?.(winner.current, 'focus');
  }}>
    <View style={styles.backdrop}>
      {!onBack && <Pressable testID="prize-scrim" style={StyleSheet.absoluteFill}
        accessible={false} focusable={false} tabIndex={-1} importantForAccessibility="no"
        disabled={disabled} onPress={dismiss} />}
      <SafeAreaView pointerEvents="box-none" style={styles.position}>
        <View accessibilityViewIsModal role={web ? undefined : 'dialog'}
          onAccessibilityEscape={dismiss} style={[styles.card, themed.card]}>
          <ScrollView bounces={false} style={styles.scroll}>
            {newResult && <WheelSound cue="prize" />}
            <View accessible ref={winner} testID="prize-result" accessibilityRole="header"
              tabIndex={web ? -1 : undefined} accessibilityLabel={resultLabel} style={[styles.result, themed.result]}>
              <View aria-hidden style={[styles.medallion, themed.medallion]}>
                <AppIcon name="gift" size={24} color={colors.gold} />
              </View>
              <Text style={[styles.title, themed.title, type]}>{t('Your pamasko!')}</Text>
              <Text style={[styles.amount, type, { fontSize: amountFontSize }]}
                numberOfLines={web ? undefined : 1} adjustsFontSizeToFit={!web}>{amount}</Text>
            </View>
            <View style={styles.actions}>
              {error && <Text accessibilityRole="alert" style={themed.error}>{error}</Text>}
              {error && onReload && <Action label={t('Reload wheel')} onPress={onReload} disabled={busy} />}
              <Action tone="gold" label={busy ? t('Saving…') : primaryLabel} onPress={onPrimary} disabled={disabled} />
              {onRemove && <Action tone="danger" label={t('Remove from wheel')}
                accessibilityLabel={t('Remove prize of {amount} from wheel', { amount })}
                onPress={onRemove} disabled={disabled} />}
            </View>
          </ScrollView>
        </View>
      </SafeAreaView>
      {celebrate && <Confetti width={width} height={height} />}
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#081A14CD' },
  position: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  card: { borderRadius: 26, overflow: 'hidden', width: '100%', maxWidth: 384, flexShrink: 1, borderWidth: 1 },
  scroll: { flexGrow: 0 },
  actions: { padding: 16, gap: 8 },
  result: { paddingHorizontal: 20, paddingVertical: 22, gap: 8 },
  medallion: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', width: 48, height: 48,
    borderRadius: 24, borderWidth: 1, marginBottom: 2 },
  title: { fontSize: 24, textAlign: 'center' },
  amount: { color: '#F8DA91', textAlign: 'center', fontVariant: ['tabular-nums'] },
  confetti: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  piece: { position: 'absolute', top: 0, left: 0, width: 6 },
});

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: { backgroundColor: colors.paper, borderColor: colors.line },
  result: { backgroundColor: colors.brand },
  medallion: { backgroundColor: '#F4CB7518', borderColor: '#F4CB755C' },
  title: { color: colors.cream },
  error: { color: colors.berry, fontSize: 16 },
});
