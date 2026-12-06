import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';

// Reads and commands share a focus generation so late completions cannot navigate
// or overwrite a newly focused screen. Commands lock before the first await.
export function useFocusedData<T>(read: () => Promise<T>, keepDataDuringRead = false) {
  const [data, setData] = useState<{ value: T; restored: boolean } | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const generation = useRef(0);
  const locked = useRef(true);
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision((n) => n + 1);
  useFocusEffect(useCallback(() => {
    const token = ++generation.current;
    locked.current = true;
    setBusy(true);
    setError(false);
    if (!keepDataDuringRead) setData(null);
    read().then((value) => {
      if (token === generation.current) setData({ value, restored: true });
    }, () => { if (token === generation.current) setError(true); }).finally(() => {
      if (token === generation.current) { locked.current = false; setBusy(false); }
    });
    return () => { generation.current++; locked.current = true; };
    // A requested reload repeats this focused read even when read is unchanged.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keepDataDuringRead, read, revision]));

  async function run<R>(work: () => Promise<R>, apply: (result: R, interrupted: boolean) => void) {
    if (locked.current) return;
    locked.current = true;
    const token = generation.current;
    setBusy(true); setError(false);
    let interrupted = AppState.currentState === 'background';
    const lifecycle = AppState.addEventListener('change', state => {
      if (state === 'background') interrupted = true;
    });
    try {
      const result = await work();
      if (token === generation.current) apply(result, interrupted);
    } catch {
      if (token === generation.current) setError(true);
    } finally {
      lifecycle.remove();
      if (token === generation.current) { locked.current = false; setBusy(false); }
    }
  }
  return { data, busy, error, reload, run, replace: (value: T, restored = false) => setData({ value, restored }) };
}
