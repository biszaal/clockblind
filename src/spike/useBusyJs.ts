import { useEffect } from 'react';

const BUSY_EVERY_MS = 500;
const BUSY_FOR_MS = 200;

/**
 * While `active`, blocks the JS thread for 200 ms every 500 ms. The spike uses
 * it to check that touch-timestamp elapsed stays honest while JS is janky.
 */
export function useBusyJs(active: boolean) {
  useEffect(() => {
    if (!active) {
      return;
    }
    const id = setInterval(() => {
      const until = performance.now() + BUSY_FOR_MS;
      while (performance.now() < until) {
        // Deliberately spin: this is the jank we are testing against.
      }
    }, BUSY_EVERY_MS);
    return () => clearInterval(id);
  }, [active]);
}
