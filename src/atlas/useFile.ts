import { useCallback, useEffect, useState } from 'react';

export interface Loaded<T> { value?: T; failed: boolean; retry: () => void }

/** One file of the atlas. The value always belongs to `key`: an earlier country never shows under a new name. */
export function useFile<T>(load: (key: string) => Promise<T>, key: string | undefined): Loaded<T> {
  const [state, setState] = useState<{ key?: string; value?: T; failed?: boolean }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return;
    let live = true;
    load(key).then(value => { if (live) setState({ key, value }); }, () => { if (live) setState({ key, failed: true }); });
    return () => { live = false; };
  }, [load, key, attempt]);
  const retry = useCallback(() => { setState({}); setAttempt(n => n + 1); }, []);
  const own = key !== undefined && state.key === key;
  return { value: own ? state.value : undefined, failed: own && !!state.failed, retry };
}
