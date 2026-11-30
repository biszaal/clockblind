# Device test checklist

Unit tests do not cover touch latency, the haptic motor or the system share sheet. Run this on a real iPhone and a real Android phone, using a development build (`eas build --profile development`), not Expo Go. For the PostHog rows, use a build that has both `EXPO_PUBLIC_POSTHOG_API_KEY` and `EXPO_PUBLIC_POSTHOG_HOST` set. A build without them sends nothing, which is what the stub is for.

Record the median gap and the worst gap in the Notion decision log. Phase 1 already has one pair of phones; repeat if the timing code changes.

## Tap latency

The number on screen while the clock runs is cosmetic. The result must come from the touch timestamps.

1. Open a development build. On Home, tap Spike (it is hidden in production builds).
2. Do 20 runs on each phone, aiming for 10.00. Start and stop on finger down, not on lift.
3. Write down native elapsed, performance.now() elapsed, and the gap. Native and performance.now() should agree within about 5 ms on almost every run. Android timestamps are whole milliseconds, so expect about ±1 ms of quantisation.
4. Turn Busy JS on and do another 10 runs. The running number may stutter. The native elapsed result should not drift with the stutter. Performance.now() elapsed may be off by up to about 200 ms. That difference is the point of the test.
5. Leave Spike. Play a solo round at 10.00 and stop just after the display rolls to 10.00. In the Metro log, confirm a line like `[round] raw … ms -> stored … ms -> shows …`. 10,009 ms must show 10.00. The result screen must match “shows”, not the raw milliseconds.

## Haptics

1. Settings → Haptics on. Stop a solo round. The phone should give a light tap as the result locks in.
2. Double-tap START so the round voids (under 0.30 s). The phone should give the warning haptic, and the screen should say “Void, try again”, with no time.
3. Turn Haptics off. Repeat both. There should be no vibration. The times should be unchanged.
4. Clockblind plays no sounds. Confirm nothing is audible on stop, on void, or in Settings.

## Share sheet

1. Finish a solo Blind round and tap Share. The system sheet should open with a portrait PNG, 9:16, sharp on the phone. It should show the time to 0.01 s, the target, early / late or dead on, the grade, a Blind badge and the word Clockblind. It should not show a store URL.
2. Share it to WhatsApp, and to a story target if one is installed. Then start a share and cancel the sheet. You should land back on the result with no error. Tap Share again. A second card should still be produced.
3. Finish a party of three, with one name you will recognise. Share from the reveal. The card should list that name in the same order as the screen, closest first. Cancelling and sharing again should work.
4. Finish a daily. The card should say Daily and the number, or Daily and Practice if it was not the first attempt of the UTC day.

## The rest of the matrix

Do each row on both phones.

| Check | Steps |
| --- | --- |
| Blind never shows the time early | Solo, Blind. From the moment you tap START until the result, the digits must not appear. Peek hides them after 3.00 s and does not bring them back. |
| Background voids | Start a round, then open the app switcher or Control Centre before you stop. The round should void. You should not get a result. |
| Second finger voids | While a round is running, put a second finger on the screen. It should void. A single stray tap that is not on the button, with only one finger, should not void. Stopping is the finger on STOP. |
| Party, no early reveal | Three players, then six. After each stop the screen says Locked in and does not show a time. The ranking appears only after the last player. Two voids for one player lists them as No time, after one retry. Ties on the same millisecond share a place. Rematch keeps the names and changes the target. |
| Daily | On the same UTC day, both phones show the same target. Play it, go home, play it again. The second result is marked Practice and names the counted time. Set the phone’s date to tomorrow (honour system): the target changes. Set it back afterwards. |
| Large text | Set the system text size to the largest. Home, a round, a result and Settings should still be usable. The big timer digits should not wrap or overflow. The START / STOP button stays at the bottom. |
| Screen reader | With VoiceOver or TalkBack, focus the main button. It should say “Start the clock” or “Stop the clock”, with the hint that it counts the moment you touch. |
| Aeroplane mode | Turn radios off. Solo, party, daily, bests and the share sheet (to an on-device target, or cancel) should still work. |
| PostHog | With a keyed build, play a solo round, a party, a daily and a share. In the PostHog activity view, confirm only the allowlisted events, with no player name and no exact time. Session replay should show no recording. With an unkeyed build, confirm no requests to PostHog. |
