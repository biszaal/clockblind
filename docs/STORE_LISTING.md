# Store listing

English (UK). Plain wording for App Store Connect and Play Console. Do not put “TikTok” in the name, subtitle, icon or description. The icon and splash already in `assets/images/` are the ones `app.json` points at. The app runs on iPhone and iPad.

Suggested category: Games, Casual. Age rating is a form you fill in: the app has no ads, no accounts and no unrestricted web. Party names are typed in the room and leave the phone only on a picture the group chooses to share. There is no public feed.

Privacy URL: <https://biszaal.github.io/clockblind/privacy/>

Support URL (App Store): <https://biszaal.github.io/clockblind/support/>

Marketing URL (optional): <https://biszaal.github.io/clockblind/>

The pages are in `site/` and go live through the Pages workflow when they reach `main`.

## App Store

**Name** (30)

Clockblind

**Subtitle** (30)

Stop the clock on a time

**Promotional text** (170), optional

Stop a clock as close as you can to the target. Play on your own, pass one phone around, or take the daily target.

**Description**

Stop it on exactly 10.00. Blind.

Clockblind is a stop-the-clock game. You start a timer and stop it as close as you can to a target, such as 10.00 seconds. The result comes from the moment you touch the screen, and it is shown to a hundredth of a second.

Play on your own, pass one phone around a group, or take the daily target. Everyone gets the same daily target on the same UTC day. It runs on iPhone and iPad, in portrait and landscape on iPad, including Split View.

A round

Tap to start and tap to stop. The clock counts the touch, not the lift. Visible shows the running clock. Peek shows it for the first 3 seconds, then hides it. Blind hides it until the result. A round is at most 15.00 seconds.

A round is void if you leave the app, if you stop in under 0.30 seconds, or if a second finger touches the screen. A void is not given a time. The message is “Void, try again”.

Party

Two to six players, one phone. Each person takes a turn. Times stay hidden until everyone has played, then a ranked list shows who was closest. A voided turn gets one retry. Rematch keeps the names and picks a new target.

Daily

One Blind target per UTC day, between 3.00 and 15.00 seconds. The first finished attempt counts. Later attempts that day are practice. A streak counts consecutive UTC days on this phone. The number starts at a fixed date set in the app.

Your results

Bests and recent attempts stay on this phone. There is no account, no ads and no online leaderboard. You can share a picture of a result, or of the party ranking, through the share sheet. If the picture cannot be made, the share is plain text instead.

**Keywords** (100, no spaces)

stopwatch,timer,party,daily,blind,reflex,timing,seconds,challenge,phone,group,pass,accuracy,reaction

## Google Play

**App name** (50)

Clockblind

**Short description** (80)

Stop a clock on an exact time. Solo, pass-the-phone, or a daily target.

**Full description**

Stop it on exactly 10.00. Blind.

Clockblind is a stop-the-clock game. You start a timer and stop it as close as you can to a target, such as 10.00 seconds. The result comes from the moment you touch the screen, and it is shown to a hundredth of a second.

Play on your own, pass one phone around a group, or take the daily target. Everyone gets the same daily target on the same UTC day. It runs on phones and tablets. On a large screen the clock and the stop button use the extra space.

A round
Tap to start and tap to stop. The clock counts the touch, not the lift. Visible shows the running clock. Peek shows it for the first 3 seconds, then hides it. Blind hides it until the result. A round is at most 15.00 seconds.

A round is void if you leave the app, if you stop in under 0.30 seconds, or if a second finger touches the screen. A void is not given a time. The message is “Void, try again”.

Party
Two to six players, one phone. Each person takes a turn. Times stay hidden until everyone has played, then a ranked list shows who was closest. A voided turn gets one retry. Rematch keeps the names and picks a new target.

Daily
One Blind target per UTC day, between 3.00 and 15.00 seconds. The first finished attempt counts. Later attempts that day are practice. A streak counts consecutive UTC days on this phone.

Your results
Bests and recent attempts stay on this phone. There is no account, no ads and no online leaderboard. You can share a picture of a result, or of the party ranking, through the share sheet. If the picture cannot be made, the share is plain text instead.

## iPad screenshots

iPad is supported, so App Store Connect needs a 13-inch iPad screenshot set. Use the 13-inch iPad Pro (M4) size:

- Portrait: 2064 × 2752 px
- Landscape: 2752 × 2064 px

Up to 10 images. Suggested set, in this order:

1. Home, portrait, with the line “Stop it on exactly 10.00. Blind.”
2. Home, landscape, so the two-column layout is visible.
3. A Blind round, portrait, stop button in frame.
4. The result, portrait: target, stopped time, the miss in milliseconds, and the verdict.
5. The same result, landscape.
6. A party reveal.
7. Filming mode on the result, with the extra controls hidden.

Do not put “TikTok” on the screenshots. 11-inch shots are optional once the 13-inch set is uploaded. Google Play needs phone screenshots as before; a 10-inch tablet set is optional and can reuse the iPad frames.

## Builds

`eas.json` has a `production` profile: store distribution, Android App Bundle, iOS image `macos-tahoe-26.6-xcode-27.1`, version numbers taken from `app.json` and incremented by EAS. Do not submit from CI. Bishal submits by hand after the device checks in `docs/DEVICE_TEST_CHECKLIST.md`.

```bash
eas build --profile production --platform ios
eas build --profile production --platform android
```

Set `EXPO_PUBLIC_POSTHOG_API_KEY` and `EXPO_PUBLIC_POSTHOG_HOST` on the production environment before that build if analytics should be on. See `.env.example`.

The `production` submit profile has both platforms. iOS uses the team ID and App Store Connect app ID already in `eas.json`. Android uploads to the internal testing track as a draft, so nothing rolls out until the release is finished by hand in Play Console. Android needs two things first: the app created in Play Console, and a Google service account key assigned to the app on EAS (`eas credentials --platform android`). The key is never committed: `eas.json` has no `serviceAccountKeyPath`, so EAS uses the key stored for the app.

```bash
eas submit --profile production --platform ios
eas submit --profile production --platform android
```
