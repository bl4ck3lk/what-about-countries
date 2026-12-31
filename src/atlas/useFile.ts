import { useCallback, useEffect, useReducer, useState } from 'react';
import type { Loader } from './data';

export interface Loaded<T> { value?: T; failed: boolean; retry: () => void }

/** One file of the atlas. A file that has arrived before is there at once. */
export function useFile<T>(load: Loader<T>, key: string | undefined): Loaded<T> {
  const [failed, setFailed] = useState<string>(), [attempt, setAttempt] = useState(0), [, redraw] = useReducer((n: number) => n + 1, 0);
  const value = key ? load.peek(key) : undefined;
  useEffect(() => {
    if (!key || load.peek(key)) return;
    let live = true;
    setFailed(undefined);
    load(key).then(() => { if (live) redraw(); }, () => { if (live) setFailed(key); });
    return () => { live = false; };
  }, [load, key, attempt]);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  return { value, failed: !value && !!key && failed === key, retry };
}
