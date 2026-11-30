import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { finishedAnalytics, track } from '@/analytics';
import { DAILY_START_DATE } from '@/config';
import { loadDailyRecords, recordDailyAttempt } from '@/storage';
import { dailyNumber, dailyTargetMs, utcDateKey } from '@/timing';
import { RoundStage } from '@/ui/RoundStage';

/** Today's daily target, always Blind. The UTC date is fixed when the screen opens. */
export default function DailyRound() {
  const [dateKey] = useState(() => utcDateKey(new Date()));
  const targetMs = dailyTargetMs(dateKey);
  const number = dailyNumber(dateKey, DAILY_START_DATE);
  const [alreadyCounted, setAlreadyCounted] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    loadDailyRecords().then((records) => {
      if (mounted.current) {
        setAlreadyCounted(Boolean(records[dateKey]));
      }
    });
    return () => {
      mounted.current = false;
    };
  }, [dateKey]);

  const onStopped = async (elapsedMs: number) => {
    const outcome = await recordDailyAttempt({ dateKey, targetMs, elapsedMs, at: new Date().toISOString() });
    track({
      name: 'daily_finished',
      properties: { counted: outcome.counted, error_bucket: finishedAnalytics(elapsedMs, targetMs).error_bucket },
    });
    if (!mounted.current) {
      return;
    }
    router.replace({
      pathname: '/result',
      params: {
        mode: 'daily',
        elapsedMs: String(elapsedMs),
        targetMs: String(targetMs),
        visibility: 'blind',
        dailyNumber: number === null ? '' : String(number),
        counted: outcome.counted ? '1' : '0',
        countedMs: String(outcome.record.elapsedMs),
        streak: String(outcome.streak),
      },
    });
  };

  const name = number === null ? 'Daily' : `Daily #${number}`;
  return (
    <RoundStage
      label={alreadyCounted ? `${name} practice` : name}
      mode="daily"
      onQuit={() => router.back()}
      onStopped={(ms) => void onStopped(ms)}
      targetMs={targetMs}
      visibility="blind"
    />
  );
}
