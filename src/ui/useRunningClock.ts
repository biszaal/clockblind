import { useFrameCallback, useSharedValue } from 'react-native-reanimated';

/**
 * Cosmetic running display, driven on the UI thread so it keeps moving while
 * the JS thread is busy. The result NEVER comes from here: on stop the display
 * is overwritten with the elapsed time computed from touch timestamps.
 */
export function useRunningClock() {
  const running = useSharedValue(false);
  const firstFrameTs = useSharedValue(-1);
  const displayMs = useSharedValue(0);

  useFrameCallback((frame) => {
    if (!running.get()) {
      return;
    }
    if (firstFrameTs.get() < 0) {
      firstFrameTs.set(frame.timestamp);
    }
    displayMs.set(frame.timestamp - firstFrameTs.get());
  });

  const start = () => {
    firstFrameTs.set(-1);
    displayMs.set(0);
    running.set(true);
  };

  /** Freeze the display on the real result. */
  const stop = (resultMs: number) => {
    running.set(false);
    displayMs.set(resultMs);
  };

  /** Back to 0.00, e.g. after a void. */
  const reset = () => {
    running.set(false);
    displayMs.set(0);
  };

  return { displayMs, start, stop, reset };
}
