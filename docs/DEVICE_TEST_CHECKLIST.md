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

1. Finish a solo Blind round and tap Share result. The system sheet should open with a portrait PNG, 9:16, sharp on the phone. It should show the time to 0.01 s, the target, the miss in milliseconds, a short verdict, the challenge line and the word Clockblind. It should not show a store URL.
2. Share it to WhatsApp, and to a story target if one is installed. Then start a share and cancel the sheet. You should land back on the result with no error. Tap Share result again. A second card should still be produced. The result must still be on screen: nothing dismisses it on its own.
3. Finish a party of three, with one name you will recognise. Share from the reveal. The card should list that name in the same order as the screen, closest first. Cancelling and sharing again should work.
4. Finish a daily. The card should say Daily and the number, or Daily and Practice if it was not the first attempt of the UTC day.

## iPad, a small phone, and filming

Do the iPad rows on a real iPad (13-inch if you have one). Do the phone rows on a small phone, such as an iPhone SE, as well as the usual test phones.

| Check | Steps |
| --- | --- |
| iPad portrait | Install a development build. Home should show the challenge “Stop it on exactly 10.00. Blind.” and a centred column, not a phone UI stretched to the edges. Type and the stop button should be larger than on a phone. The stop button must be comfortable to hit. |
| iPad landscape | Rotate on Home, during a round, and on the result. The clock and the stop button should sit side by side when the window is wide. Text should not stretch across the full width. On the result, the Best row must be fully visible above Again and Share. In the 13-inch iPad simulator it was cut off behind them in landscape (Release build, 14 Dec 2026). |
| Rotate mid-round | Start a Blind 10.00 round in portrait, then rotate to landscape before you stop. The round must keep running. The digits, if visible, must not reset. Stop, and the result must match the touch. |
| Split View and Slide Over | On iPad, put Clockblind beside another app, then drag the divider. The layout should reflow. A narrow pane should look like the phone layout. Slide Over should stay usable. This is on because the app does not set UIRequiresFullScreen. |
| Small phone | On a short phone, play the 10.00 Blind challenge and open the result. The stop button, the target, the stopped time, the miss in ms and the verdict must all be on screen or reachable without the button sitting under the home indicator. Nothing should clip. |
| Filming mode | Settings → Filming mode on. Home hides bests and the dev Spike link. The round hides the badge and the line under the button, and the clock and button are larger. The result hides the meter and the bests, and keeps a large target, stopped time, miss and verdict. Turn it off again from Settings. The app must not ask for the camera or the microphone. |
| Screen recording | With Filming mode on, record the screen (iOS Control Centre, or Android screen record) of one Blind attempt and the result. Play it back. The score should be readable. The stop button and the result should sit above the bottom fifth of the frame and clear of the right-hand edge. |
| Share sheet, both platforms | On iOS and on Android, Share result opens the system sheet. Cancel it. Share again. The PNG is 9:16. If you can force the picture capture to fail, the sheet should still open with plain text that includes Clockblind, the challenge and the score, and no store URL. |

## The rest of the matrix

Do each row on both phones.

| Check | Steps |
| --- | --- |
| Blind never shows the time early | Solo, Blind. From the moment you tap START until the result, the digits must not appear. Peek hides them after 3.00 s and does not bring them back. |
| Background voids | Start a round, then open the app switcher or Control Centre before you stop. The round should void. You should not get a result. |
| Second finger voids | While a round is running, put a second finger on the screen. It should void. A single stray tap that is not on the button, with only one finger, should not void. Stopping is the finger on STOP. |
| Party, no early reveal | Three players, then six. After each stop the screen says Locked in and does not show a time. The ranking appears only after the last player. Two voids for one player lists them as No time, after one retry. Ties on the same millisecond share a place. Rematch keeps the names and changes the target. |
| First tap after STOP | In a party, stop a round, then tap Pass to … once. It must move on with one tap. In the iOS simulator under automation, the first tap after STOP was lost and a second tap was needed (STOP acts on finger down, and its screen goes away while the finger is still on it). Check on a real iPhone and a real Android phone. Do the same for Again on a solo result. If one tap is not enough, it is a bug to fix before release. |
| Daily | On the same UTC day, both phones show the same target. Play it, go home, play it again. The second result is marked Practice and names the counted time. Set the phone’s date to tomorrow (honour system): the target changes. Set it back afterwards. |
| Large text | Set the system text size to the largest. Home, a round, a result and Settings should still be usable. The big timer digits should not wrap or overflow. The START / STOP button stays at the bottom. |
| Screen reader | With VoiceOver or TalkBack, focus the main button. It should say “Start the clock” or “Stop the clock”, with the hint that it counts the moment you touch. |
| Aeroplane mode | Turn radios off. Solo, party, daily, bests and the share sheet (to an on-device target, or cancel) should still work. |
| PostHog | With a keyed build, play a solo round, a party, a daily and a share. In the PostHog activity view, confirm only the allowlisted events, with no player name and no exact time. Session replay should show no recording. With an unkeyed build, confirm no requests to PostHog. |
