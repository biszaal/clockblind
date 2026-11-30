import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';

import { recordSoloAttempt } from '@/storage';
import { isValidTargetMs, parseVisibility, type Visibility } from '@/timing';
import { BadLink } from '@/ui/BadLink';
import { RoundStage } from '@/ui/RoundStage';

export default function SoloRoundRoute() {
  const params = useLocalSearchParams<{ targetMs?: string; visibility?: string }>();
  const targetMs = Number(params.targetMs);
  const visibility = parseVisibility(params.visibility);
  if (!isValidTargetMs(targetMs) || visibility === null) {
    return <BadLink />;
  }
  return <SoloRound targetMs={targetMs} visibility={visibility} />;
}

function SoloRound({ targetMs, visibility }: { targetMs: number; visibility: Visibility }) {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const onStopped = async (elapsedMs: number) => {
    const outcome = await recordSoloAttempt({
      mode: 'solo',
      at: new Date().toISOString(), // when it happened, for history only; never used for timing
      targetMs,
      visibility,
      elapsedMs,
    });
    if (!mounted.current) {
      return; // the player quit while it saved
    }
    router.replace({
      pathname: '/result',
      params: {
        mode: 'solo',
        elapsedMs: String(elapsedMs),
        targetMs: String(targetMs),
        visibility,
        newBest: outcome.isNewBest ? '1' : '0',
        bestMs: String(outcome.best.elapsedMs),
        previousBestMs: outcome.previous ? String(outcome.previous.elapsedMs) : '',
      },
    });
  };

  return (
    <RoundStage
      label="Solo"
      mode="solo"
      onQuit={() => router.back()}
      onStopped={(ms) => void onStopped(ms)}
      targetMs={targetMs}
      visibility={visibility}
    />
  );
}
