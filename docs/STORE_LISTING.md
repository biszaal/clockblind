# Store listing

English (UK). Plain wording for App Store Connect and Play Console. Do not put “TikTok” in the name, subtitle or icon. The icon and splash already in `assets/images/` are the ones `app.json` points at.

Suggested category: Games, Casual. Age rating is a form you fill in: the app has no ads, no accounts and no unrestricted web. Party names are typed in the room and leave the phone only on a picture the group chooses to share. There is no public feed.

Privacy URL: host `docs/PRIVACY.md` and paste that URL. It is not in the app binary yet (`PRIVACY_POLICY_URL` is empty; Settings opens the in-app note until the constant is set).

## App Store

**Name** (30)

Clockblind

**Subtitle** (30)

Stop the clock on a time

**Promotional text** (170), optional

Stop a clock as close as you can to the target. Play on your own, pass one phone around, or take the daily target.

**Description**

Clockblind is a stop-the-clock game. You start a timer and stop it as close as you can to a target, such as 10.00 seconds. The result comes from the moment you touch the screen, and it is shown to a hundredth of a second.

Play on your own, pass one phone around a group, or take the daily target. Everyone gets the same daily target on the same UTC day.

A round

Tap to start and tap to stop. The clock counts the touch, not the lift. Visible shows the running clock. Peek shows it for the first 3 seconds, then hides it. Blind hides it until the result.

A round is void if you leave the app, if you stop in under 0.30 seconds, or if a second finger touches the screen. A void is not given a time. The message is “Void, try again”.

Party

Two to six players, one phone. Each person takes a turn. Times stay hidden until everyone has played, then a ranked list shows who was closest. A voided turn gets one retry. Rematch keeps the names and picks a new target.

Daily

One Blind target per UTC day, between 3.00 and 15.00 seconds. The first finished attempt counts. Later attempts that day are practice. A streak counts consecutive UTC days on this phone. The number starts at a fixed date set in the app.

Your results

Bests and recent attempts stay on this phone. There is no account, no ads and no online leaderboard. You can share a picture of a result, or of the party ranking, through the share sheet.

**Keywords** (100, no spaces)

stopwatch,timer,party,daily,blind,reflex,timing,seconds,challenge,phone,group,pass,accuracy,reaction

## Google Play

**App name** (50)

Clockblind

**Short description** (80)

Stop a clock on an exact time. Solo, pass-the-phone, or a daily target.

**Full description**

Clockblind is a stop-the-clock game. You start a timer and stop it as close as you can to a target, such as 10.00 seconds. The result comes from the moment you touch the screen, and it is shown to a hundredth of a second.

Play on your own, pass one phone around a group, or take the daily target. Everyone gets the same daily target on the same UTC day.

A round
Tap to start and tap to stop. The clock counts the touch, not the lift. Visible shows the running clock. Peek shows it for the first 3 seconds, then hides it. Blind hides it until the result.

A round is void if you leave the app, if you stop in under 0.30 seconds, or if a second finger touches the screen. A void is not given a time. The message is “Void, try again”.

Party
Two to six players, one phone. Each person takes a turn. Times stay hidden until everyone has played, then a ranked list shows who was closest. A voided turn gets one retry. Rematch keeps the names and picks a new target.

Daily
One Blind target per UTC day, between 3.00 and 15.00 seconds. The first finished attempt counts. Later attempts that day are practice. A streak counts consecutive UTC days on this phone.

Your results
Bests and recent attempts stay on this phone. There is no account, no ads and no online leaderboard. You can share a picture of a result, or of the party ranking, through the share sheet.

## Builds

`eas.json` has a `production` profile: store distribution, Android App Bundle, iOS image `macos-tahoe-26.6-xcode-27.1`, version numbers taken from `app.json` and incremented by EAS. Do not submit from CI. Bishal submits by hand after the device checks in `docs/DEVICE_TEST_CHECKLIST.md`.

```bash
eas build --profile production --platform ios
eas build --profile production --platform android
```

Set `EXPO_PUBLIC_POSTHOG_API_KEY` and `EXPO_PUBLIC_POSTHOG_HOST` on the production environment before that build if analytics should be on. See `.env.example`.
