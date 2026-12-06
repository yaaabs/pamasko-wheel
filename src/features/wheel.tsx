import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useThemedStyles, type AppColors, useAppPreferences } from '../ui/app-preferences';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureStateManager, useManualGesture } from 'react-native-gesture-handler';
import Animated, { ReduceMotion, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import type { GiftPool } from '../domain/gifts';
import { buildWheelSegments, getWinningRotation } from '../domain/wheel';
import { money } from '../ui/common';
import { useWheelTick } from '../ui/wheel-sound';
import { moveGrab, releaseMotion, tapMotion, wheelAngle, type WheelGrab } from './wheel-input';
import { crossedWheelBoundary, defaultSpinSpeed, getSpinTarget, spinDurationMs, spinEasing, type SpinSpeed } from './wheel-spin-motion';

export const sliceColors = ['#1d5043', '#963b4d', '#79602e', '#38636a', '#684157', '#46633d'];
const markerSlots = [0, 1, 2, 3, 4, 5];

function wheelTime() {
  'worklet';
  return Date.now();
}

function point(angle: number, radius: number) {
  const radians = ((angle - 90) * Math.PI) / 180;
  return { x: 150 + radius * Math.cos(radians), y: 150 + radius * Math.sin(radians) };
}

function spaceCallouts(entries: readonly { center: number; giftIndex: number }[]) {
  const spacing = 7;
  let seam = 0;
  let widestGap = 0;
  for (let index = 0; index < entries.length; index += 1) {
    const next = (index + 1) % entries.length;
    const gap = entries[next].center - entries[index].center + (next === 0 ? 360 : 0);
    if (gap > widestGap) {
      widestGap = gap;
      seam = next;
    }
  }
  if (!entries.length) return [];
  const ordered = [...entries.slice(seam), ...entries.slice(0, seam)];
  const boundary = ordered[0].center - widestGap / 2;
  const centers = ordered.map(({ center }) => center < ordered[0].center ? center + 360 : center);
  const forward: number[] = [];
  const backward: number[] = [];
  const lowerBound = boundary + spacing / 2;
  const upperBound = boundary + 360 - spacing / 2;
  // Pack both ways from an empty part of the rim, so neighboring marks share the displacement.
  for (let index = 0; index < centers.length; index += 1) {
    const previousLimit = index === 0 ? lowerBound : forward[index - 1] + spacing;
    forward[index] = Math.min(upperBound - (centers.length - 1 - index) * spacing,
      Math.max(centers[index], previousLimit));
  }
  for (let index = centers.length - 1; index >= 0; index -= 1) {
    const nextLimit = index === centers.length - 1 ? upperBound : backward[index + 1] - spacing;
    backward[index] = Math.max(lowerBound + index * spacing, Math.min(centers[index], nextLimit));
  }
  return ordered.map((entry, index) => ({ ...entry, angle: (forward[index] + backward[index]) / 2 }));
}

export default function Wheel({ pool, winner, spinning, speed = defaultSpinSpeed, reducedMotion = false, onSpin, disabled = false, saving = false, onSettled, afterWheel, diameter, renderStage }: {
  pool: GiftPool; winner?: number; spinning: boolean; onSpin?: () => void; disabled?: boolean; onSettled?: () => void;
  speed?: SpinSpeed; reducedMotion?: boolean;
  saving?: boolean; afterWheel?: ReactNode;
  diameter?: number;
  renderStage?: (face: ReactNode, legend: ReactNode) => ReactNode;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors, t } = useAppPreferences();
  const { fontScale } = useWindowDimensions();
  const [layoutWidth, setFrameWidth] = useState(300);
  const frameWidth = diameter ?? layoutWidth;
  const fontSize = Math.max(16, 13 * fontScale * 336 / frameWidth);
  const segments = buildWheelSegments(pool).map(segment => {
    const span = segment.endDegrees - segment.startDegrees;
    const center = segment.startDegrees + span / 2;
    const amount = money(segment.amountCentavos);
    const labelWidth = amount.length * fontSize * 0.76;
    const innerEdge = 85 - labelWidth / 2;
    const labelFits = innerEdge >= 41 &&
      2 * innerEdge * Math.sin(Math.min(span, 180) * Math.PI / 360) >= fontSize + 4;
    return { ...segment, amount, center, labelFits, span, fill: sliceColors[segment.giftIndex % sliceColors.length] };
  });
  const legend = segments.filter(segment => !segment.labelFits);
  const callouts = spaceCallouts(legend);
  const labeledAmounts = segments.filter(segment => segment.labelFits).map(segment => segment.amount);
  const target = winner === undefined ? 0 : getWinningRotation(pool, winner);
  const geometry = segments.map(({ amountCentavos, quantity }) => `${amountCentavos}:${quantity}`).join('|');
  const lastGeometry = useRef(geometry);
  const rotation = useSharedValue(target);
  const restingRotation = useSharedValue(target);
  const spinRunning = useSharedValue(false);
  const pointerRotation = useSharedValue(0);
  const lastDeflection = useSharedValue(0);
  const lastTick = useSharedValue(0);
  const tick = useWheelTick();
  const boundaries = segments.map(({ startDegrees }) => startDegrees);
  const drag = useSharedValue<WheelGrab | null>(null);
  const began = useSharedValue(false);
  const active = useSharedValue(false);
  const claimRequested = useSharedValue(false);
  const rejected = useSharedValue(false);
  const motion = useSharedValue(tapMotion);
  const requested = useSharedValue(false);
  const pressed = useSharedValue(false);
  const blocked = disabled || saving || spinning || winner !== undefined || segments.length === 0;
  const spinAction = useRef(onSpin);
  useEffect(() => {
    spinAction.current = blocked ? undefined : onSpin;
    return () => { spinAction.current = undefined; };
  }, [blocked, onSpin]);
  const dispatchSpin = useCallback(() => spinAction.current?.(), []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: rotation.get() + 'deg' }],
    opacity: pressed.get() ? 0.88 : 1,
  }));
  const pointerStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${pointerRotation.get()}deg` }] }));

  useAnimatedReaction(() => spinning && !reducedMotion && spinRunning.get() ? rotation.get() : null, (current, previous) => {
    if (current === null || previous === null || !crossedWheelBoundary(boundaries, previous, current)) return;
    const now = wheelTime();
    if (now - lastDeflection.get() >= 85) {
      lastDeflection.set(now);
      pointerRotation.set(withSequence(
        withTiming(current > previous ? -12 : 12, { duration: 28, reduceMotion: ReduceMotion.Never }),
        withSpring(0, { stiffness: 450, damping: 18, mass: 0.25, reduceMotion: ReduceMotion.Never }),
      ));
    }
    if (tick && now - lastTick.get() >= 40) {
      lastTick.set(now);
      scheduleOnRN(tick, now);
    }
  });

  useEffect(() => {
    if (!spinning || reducedMotion) return;
    scheduleOnUI((landing) => {
      'worklet';
      const launch = motion.get();
      drag.set(null);
      pressed.set(false);
      motion.set(tapMotion);
      spinRunning.set(true);
      rotation.set(withTiming(getSpinTarget(rotation.get(), landing, speed, launch), {
        // The app has already checked the live system preference. Reanimated caches it at startup.
        duration: spinDurationMs[speed], easing: progress => spinEasing(progress, speed), reduceMotion: ReduceMotion.Never,
      }, finished => {
        spinRunning.set(false);
        if (finished && onSettled) scheduleOnRN(onSettled);
      }));
    }, target);
  }, [drag, motion, onSettled, pressed, reducedMotion, rotation, speed, spinRunning, spinning, target]);

  useEffect(() => {
    if (spinning && !reducedMotion) return;
    spinRunning.set(false);
    pointerRotation.set(0);
    if (winner !== undefined) {
      lastGeometry.current = geometry;
      restingRotation.set(target);
      motion.set(tapMotion);
      rotation.set(target);
    } else if (!saving || lastGeometry.current !== geometry) {
      const reset = lastGeometry.current !== geometry;
      lastGeometry.current = geometry;
      scheduleOnUI((resetPosition) => {
        'worklet';
        if (resetPosition) restingRotation.set(0);
        motion.set(tapMotion);
        rotation.set(restingRotation.get());
        requested.set(false);
        pressed.set(false);
      }, reset);
    }
  }, [disabled, geometry, motion, pointerRotation, pressed, reducedMotion, requested, restingRotation, rotation, saving, spinRunning, spinning, target, winner]);

  const center = frameWidth / 2;
  const wheelRadius = 146 * frameWidth / (callouts.length ? 336 : 300);
  const safeRadius = Math.min(29, center * 0.28);
  const usesUIKitManualRecognizer = Platform.OS === 'ios';

  function requestSpin(launch = tapMotion) {
    'worklet';
    if (blocked || requested.get()) return;
    requested.set(true);
    pressed.set(false);
    motion.set(launch);
    scheduleOnRN(dispatchSpin);
  }

  function restoreRestingAngle() {
    'worklet';
    const rest = restingRotation.get();
    const closest = rest + 360 * Math.round((rotation.get() - rest) / 360);
    rotation.set(reducedMotion ? closest : withSpring(closest, { duration: 400, dampingRatio: 1, reduceMotion: ReduceMotion.Never }));
  }

  function cancelGrab() {
    'worklet';
    if (!drag.get()) return;
    drag.set(null);
    pressed.set(false);
    restoreRestingAngle();
  }

  function rejectGrab(handlerTag: number) {
    'worklet';
    rejected.set(true);
    cancelGrab();
    if (began.get()) GestureStateManager.fail(handlerTag);
  }

  function claimGrab(handlerTag: number) {
    'worklet';
    claimRequested.set(true);
    GestureStateManager.activate(handlerTag);
  }

  const gesture = useManualGesture({
    enabled: !!onSpin && !blocked,
    shouldCancelWhenOutside: false,
    onBegin: ({ handlerTag }) => {
      'worklet';
      // RNGH can deliver raw DOWN before its handler reaches BEGAN.
      began.set(true);
      if (rejected.get()) GestureStateManager.fail(handlerTag);
      else if (drag.get()) claimGrab(handlerTag);
    },
    onActivate: () => {
      'worklet';
      active.set(true);
    },
    onTouchesDown: ({ allTouches, handlerTag }) => {
      'worklet';
      const touch = allTouches[0];
      if (blocked || requested.get() || allTouches.length !== 1 || !touch) {
        rejectGrab(handlerTag);
        return;
      }
      const x = touch.x - center;
      const y = touch.y - center;
      if (Math.hypot(x, y) > wheelRadius) {
        rejectGrab(handlerTag);
        return;
      }
      const now = wheelTime();
      // Grab at the displayed angle, including if a previous drag is settling.
      const origin = rotation.get();
      rotation.set(origin);
      drag.set({ id: touch.id, startX: x, startY: y, startTime: now,
        angle: wheelAngle(x, y, safeRadius), travel: 0, farthest: 0,
        motionTime: now, velocity: 0, origin });
      pressed.set(true);
      if (began.get()) claimGrab(handlerTag);
    },
    onTouchesMove: ({ allTouches, handlerTag }) => {
      'worklet';
      const current = drag.get();
      if (!current) return;
      const touch = allTouches[0];
      if (allTouches.length !== 1 || touch?.id !== current.id || blocked) {
        rejectGrab(handlerTag);
        return;
      }
      const next = moveGrab(current, touch.x - center, touch.y - center, wheelTime(), safeRadius);
      drag.set(next);
      rotation.set(next.origin + next.travel * 180 / Math.PI);
    },
    onTouchesUp: ({ changedTouches, handlerTag }) => {
      'worklet';
      const current = drag.get();
      const touch = changedTouches.find(({ id }) => id === current?.id);
      if (!current || !touch) return;
      const now = wheelTime();
      const x = touch.x - center;
      const y = touch.y - center;
      const final = moveGrab(current, x, y, now, safeRadius);
      const launch = releaseMotion(final, now);
      drag.set(null);
      pressed.set(false);
      // UIKit's manual recognizer claims at .began and may never emit .changed.
      const claimed = active.get() || (usesUIKitManualRecognizer && claimRequested.get());
      if (launch && claimed && !rejected.get() && !blocked && !requested.get()) {
        rotation.set(final.origin + final.travel * 180 / Math.PI);
        requestSpin(launch);
      } else {
        restoreRestingAngle();
      }
      GestureStateManager.deactivate(handlerTag);
    },
    onTouchesCancel: () => {
      'worklet';
      // The platform is already cancelling its pointer stream.
      rejected.set(true);
      cancelGrab();
    },
    onFinalize: () => {
      'worklet';
      began.set(false);
      active.set(false);
      claimRequested.set(false);
      rejected.set(false);
      cancelGrab();
    },
  });

  const face = (
      <View style={[styles.frame, diameter !== undefined && { width: diameter }]} onLayout={event => {
        const width = event.nativeEvent.layout.width;
        if (width > 0) setFrameWidth(width);
      }}>
        <GestureDetector gesture={gesture} touchAction="none">
          <View style={[StyleSheet.absoluteFill, styles.faceClip]} accessible={labeledAmounts.length > 0}
            accessibilityRole="image" accessibilityLabel={t('Wheel prizes: {amounts}', { amounts: labeledAmounts.join(', ') })}>
            <Animated.View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, animatedStyle]}>
              <Svg width="100%" height="100%" viewBox={callouts.length ? '-18 -18 336 336' : '0 0 300 300'}>
                <Circle cx="150" cy="150" r="146" fill={colors.brand} />
                <Circle cx="150" cy="150" r="139" fill="#e3bd70" />
                {!segments.length && <Circle cx="150" cy="150" r="134" fill={colors.brand} />}
                {segments.map(({ startDegrees, endDegrees, giftIndex, fill, span }) => {
                  if (segments.length === 1) return <Circle key={giftIndex} cx="150" cy="150" r="134" fill={fill} />;
                  const start = point(startDegrees, 134);
                  const end = point(endDegrees, 134);
                  return <Path key={giftIndex}
                    d={`M150 150 L${start.x} ${start.y} A134 134 0 ${span > 180 ? 1 : 0} 1 ${end.x} ${end.y} Z`}
                    fill={fill} stroke="#f4dda8" strokeWidth={0.55} />;
                })}
                {segments.filter(segment => segment.labelFits).map(({ amount, center, giftIndex }) => {
                  const label = point(center, 85);
                  const labelRotation = center > 180 ? center - 270 : center - 90;
                  return (
                    <SvgText key={giftIndex} x={label.x} y={label.y + fontSize * 0.34} rotation={labelRotation}
                      originX={label.x} originY={label.y} fill={colors.cream} textAnchor="middle"
                      fontFamily="sans-serif" fontWeight="bold" fontSize={fontSize}>{amount}</SvgText>
                  );
                })}
                {callouts.map(({ angle, center, giftIndex }) => {
                  const wedge = point(center, 134);
                  const edge = point(center, 147);
                  const lane = 148 + (giftIndex % 4) * 2;
                  const start = point(center, lane);
                  const end = point(angle, lane);
                  const mark = point(angle, 157);
                  const shift = ((angle - center + 540) % 360) - 180;
                  const arc = Math.abs(shift) > 0.01
                    ? `A${lane} ${lane} 0 0 ${shift > 0 ? 1 : 0} ${end.x} ${end.y}`
                    : '';
                  return (
                    <Fragment key={giftIndex}>
                      <Line x1={wedge.x} y1={wedge.y} x2={edge.x} y2={edge.y} stroke={colors.gold} strokeWidth="1.3" />
                      <Path d={`M${edge.x} ${edge.y} L${start.x} ${start.y} ${arc} L${mark.x} ${mark.y}`}
                        fill="none" stroke={colors.brand} strokeWidth="0.9" />
                      <G rotation={angle} originX={mark.x} originY={mark.y}>
                        <Path d={`M${mark.x - 6.5} ${mark.y} h13`} stroke={colors.brand}
                          strokeWidth="5.5" strokeLinecap="round" />
                        {markerSlots.map(slot => (
                          <Circle key={slot} cx={mark.x - 6.25 + slot * 2.5} cy={mark.y}
                            r={(giftIndex + 1) & (1 << slot) ? 1.05 : 0.4} fill={colors.cream} />
                        ))}
                      </G>
                    </Fragment>
                  );
                })}
              </Svg>
            </Animated.View>
          </View>
        </GestureDetector>
        <Animated.View style={[styles.pointer, callouts.length > 0 && styles.calloutPointer, pointerStyle]}
          pointerEvents="none" aria-hidden>
          <Svg width="26" height="28" viewBox="0 0 26 28">
            <Path d="M2 2 H24 L13 25 Z" fill={colors.cream} stroke={colors.brand} strokeWidth="2.5" strokeLinejoin="round" />
          </Svg>
        </Animated.View>
        <View style={styles.hub} pointerEvents="none" aria-hidden>
          <Text maxFontSizeMultiplier={1.3} style={styles.hubText}>{onSpin ? t('SPIN') : '✦'}</Text>
        </View>
      </View>
  );
  const legendView = legend.length > 0 ? (
        <View style={styles.legend}>
          {legend.map(({ amount, fill, giftIndex }) => (
            <View key={giftIndex} style={styles.legendItem}>
              <Svg width="44" height="18" style={[styles.marker, { backgroundColor: fill }]} aria-hidden>
                <Line x1="6" x2="38" y1="9" y2="9" stroke={colors.cream} strokeOpacity={0.35} strokeWidth="1" />
                {markerSlots.map(slot => (
                  <Circle key={slot} cx={7 + slot * 6} cy={9} r={(giftIndex + 1) & (1 << slot) ? 2 : 0.7}
                    fill={colors.cream} />
                ))}
              </Svg>
              <Text style={styles.legendText}>{amount}</Text>
            </View>
          ))}
        </View>
  ) : null;
  return renderStage ? renderStage(face, legendView) : <View>{face}{afterWheel}{legendView}</View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  frame: { alignItems: 'center', alignSelf: 'center', justifyContent: 'center', width: '100%', maxWidth: 348, aspectRatio: 1 },
  faceClip: { overflow: 'hidden' },
  pointer: { alignSelf: 'center', position: 'absolute', top: -1, transformOrigin: '50% 0%' },
  calloutPointer: { top: '4%' },
  hub: { alignItems: 'center', justifyContent: 'center', width: 58, height: 58, borderRadius: 29,
    borderWidth: 3, borderColor: '#eed094', backgroundColor: colors.cream },
  hubText: { color: colors.onCream, fontSize: 13, fontWeight: '800' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 8 },
  legendItem: { alignItems: 'center', flexDirection: 'row', maxWidth: '100%', gap: 6, paddingHorizontal: 4 },
  marker: { borderRadius: 4 },
  legendText: { flexShrink: 1, color: colors.pine, fontSize: 14, fontWeight: '600' },
});

