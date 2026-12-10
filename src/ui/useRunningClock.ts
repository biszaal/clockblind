import { useFrameCallback, useSharedValue } from 'react-native-reanimated';

/**
 * Cosmetic running display, driven on the UI thread so it keeps moving while
 * the JS thread is busy. The result NEVER comes from here: on stop the display
 * is overwritten with the elapsed time computed from touch timestamps.
 */
export function useRunningClock() {
  const running = useSharedValue(false);
  const firstFrameTs = useSharedValue(-1);
  // Stage: count from the scheduled Go instead of from the first frame.
  const fromTs = useSharedValue(-1);
  const displayMs = useSharedValue(0);

  useFrameCallback((frame) => {
    if (!running.get()) {
      return;
    }
    if (fromTs.get() >= 0) {
      displayMs.set(Math.max(0, frame.timestamp - fromTs.get()));
      return;
    }
    if (firstFrameTs.get() < 0) {
      firstFrameTs.set(frame.timestamp);
    }
    displayMs.set(frame.timestamp - firstFrameTs.get());
  });

  /**
   * Start the display. With `startTs` (a scheduled Go on the performance.now()
   * base) it shows time since that instant; without, time since the first frame.
   * Both frame.timestamp and performance.now() are the platform's monotonic
   * clock, but the display is cosmetic either way.
   */
  const start = (startTs?: number) => {
    fromTs.set(startTs ?? -1);
    firstFrameTs.set(-1);
    displayMs.set(0);
    running.set(true);
  };

  /** Freeze the display on the real result. */
  const stop = (resultMs: number) => {
    running.set(false);
    fromTs.set(-1);
    displayMs.set(resultMs);
  };

  /** Back to 0.00, e.g. after a void. */
  const reset = () => {
    running.set(false);
    fromTs.set(-1);
    displayMs.set(0);
  };

  return { displayMs, start, stop, reset };
}
