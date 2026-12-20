import { useCallback, useEffect, useRef } from 'react';

const POLL_MS = 10_000;

// Runs `load` now and every 10 seconds while the tab is showing, and not at all while it is hidden.
// `load` must be stable (useCallback). Returns a function that asks again straight away.
export default function usePolling(load: () => Promise<void>) {
  const reload = useRef(() => {});

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let run = 0;
    const loop = async (mine: number) => {
      await load();
      if (mine === run) timer = setTimeout(() => loop(mine), POLL_MS);
    };
    const restart = () => {
      clearTimeout(timer);
      run += 1;
      if (!document.hidden) loop(run);
    };
    reload.current = restart;
    restart();
    document.addEventListener('visibilitychange', restart);
    return () => {
      run += 1;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', restart);
    };
  }, [load]);

  return useCallback(() => reload.current(), []);
}
