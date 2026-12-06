import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';

import { useSpinSpeed } from '../ui/wheel-sound';
import { spinDurationMs } from './wheel-spin-motion';

export function usePendingSpin(pendingId: string | number | undefined, restored = false) {
  const [restoredId] = useState(pendingId);
  const [settledId, setSettledId] = useState(pendingId);
  const [interruptedId, setInterruptedId] = useState<typeof pendingId>();
  const preferredSpeed = useSpinSpeed();
  const [spin, setSpin] = useState({ id: pendingId, speed: preferredSpeed });
  if (spin.id !== pendingId) setSpin({ id: pendingId, speed: preferredSpeed });
  const speed = spin.id === pendingId ? spin.speed : preferredSpeed;
  const [reducedMotion, setReducedMotion] = useState(true);
  const activeId = useRef(pendingId);
  useLayoutEffect(() => {
    activeId.current = pendingId;
    return () => { activeId.current = undefined; };
  }, [pendingId]);
  if ((reducedMotion || restored) && pendingId !== undefined && settledId !== pendingId) {
    if (reducedMotion && spin.id === pendingId && !restored) setInterruptedId(pendingId);
    setSettledId(pendingId);
  }
  const spinning = pendingId !== undefined && !reducedMotion && !restored && settledId !== pendingId;

  useEffect(() => {
    let awaitingInitialValue = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      awaitingInitialValue = false;
      setReducedMotion(enabled);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (awaitingInitialValue) setReducedMotion(enabled);
    }, () => { /* Keep motion reduced if the preference is unavailable. */ });
    return () => {
      awaitingInitialValue = false;
      subscription.remove();
    };
  }, []);

  const settle = useCallback(() => {
    if (pendingId === undefined || activeId.current !== pendingId) return;
    if (AppState.currentState === 'background' || AppState.currentState === 'inactive') {
      setInterruptedId(pendingId);
    }
    setSettledId(pendingId);
  }, [pendingId]);
  // A native animation can be cancelled without reporting successful completion.
  // Show the saved prize if the completion event never reaches JavaScript.
  useEffect(() => {
    if (!spinning) return;
    const interrupt = () => {
      if (activeId.current !== pendingId) return;
      setInterruptedId(pendingId);
      settle();
    };
    if (AppState.currentState === 'background' || AppState.currentState === 'inactive') {
      interrupt();
      return;
    }
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background' || state === 'inactive') interrupt();
    });
    const fallback = setTimeout(interrupt, spinDurationMs[speed] + 400);
    return () => {
      subscription.remove();
      clearTimeout(fallback);
    };
  }, [pendingId, settle, speed, spinning]);
  const newResult = pendingId !== undefined && !restored && pendingId !== restoredId && pendingId !== interruptedId;
  return { spinning, settle, speed, reducedMotion, newResult, celebrate: !reducedMotion && newResult };
}
