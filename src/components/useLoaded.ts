import { useEffect, useState } from 'react';

/** The result of a loader, or undefined while it loads or after it fails. */
export function useLoaded<T>(load: (() => Promise<T>) | false) {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    if (!load) return;
    let live = true;
    load().then(result => { if (live) setValue(result); }, () => { /* The section stays hidden. */ });
    return () => { live = false; };
  }, [load]);
  return value;
}
