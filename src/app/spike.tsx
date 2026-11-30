import { SpikeScreen } from '@/spike/SpikeScreen';

// Dev-only timing spike from Phase 1, kept for the Phase 5 QA matrix
// ("native vs perf gap ≤ 5 ms"). Linked from Home in development builds only.
export default function Spike() {
  return <SpikeScreen />;
}
