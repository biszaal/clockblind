# Clockblind privacy note

English (UK). This is the note to host before store submission, and the source for the App Store privacy details and the Play Data safety form. The in-app screen (Settings → Privacy policy) says the same things in short. The public version is `site/privacy/index.html`, published by GitHub Pages at <https://biszaal.github.io/clockblind/privacy/> once it is on `main`. `PRIVACY_POLICY_URL` in `src/config.ts` points there. Keep the two in step: a change here needs the same change on the public page.

Clockblind is published by Bishal (`com.biszaal.clockblind`).

## What the app does with information

Clockblind is a stop-the-clock game. It has no account, no ads and no server of its own. Scores are not sold, and there is no online leaderboard.

**On the phone.** Solo bests, the last 50 attempts, daily results, the streak and settings are stored on the device with AsyncStorage. Reset my stats deletes the scores and leaves settings as they are. Uninstalling the app deletes them.

**Party names.** Names typed for a party stay in memory until that party ends. They are not written to storage and they are not included in analytics. They appear on a shared picture, or in the plain-text share, only if the group chooses to share it.

**Share card.** Sharing uses the system share sheet. Clockblind does not upload the picture itself. If the picture cannot be made, the same sheet opens with plain text instead. The picture or the text can include a party name because the group asked to share that result. Filming mode does not use the camera or the microphone. Players record with the system screen recorder, or with another phone.

**Daily target.** The target is computed on the phone from the UTC date. Changing the phone’s date changes the target. Nothing about the daily is checked online.

**Analytics, when a key is set.** A store build can send anonymous events to [PostHog](https://posthog.com) (the host in `EXPO_PUBLIC_POSTHOG_HOST`, either the EU or the US project). The events are only:

- `app_opened`
- `round_started` — mode, clock visibility, and a target band (`10`, `5`, `15`, `custom` or `daily`)
- `round_finished` — mode, visibility, an error band and early / late / exact
- `round_voided` — mode and the reason (background, too fast, second touch)
- `party_finished` — how many players, not their names
- `daily_finished` — whether the attempt counted, and an error band
- `share_opened` — which card, when the picture sheet opens
- `result_shared` — which card, and whether the share was a picture or plain text
- `filming_mode_toggled` — on or off
- `settings_changed` — haptics or high contrast

The error band is `0`, within 0.05 s, within 0.10 s, within 0.25 s, or further. The exact time is not sent. Session replay is off. Automatic capture of touches, screens and app-lifecycle events is off. The SDK is set so PostHog does not turn the IP address into a location. Feature flags and person profiles are off. PostHog still receives the connection in order to accept the event, and it stores an anonymous id that the SDK creates on the phone. That id is not the advertising id, and the app does not use Apple’s tracking prompt.

**When no key is set.** If `EXPO_PUBLIC_POSTHOG_API_KEY` or `EXPO_PUBLIC_POSTHOG_HOST` is missing, the app does not start PostHog and sends nothing. Development builds are in that state until the variables are set in EAS.

**Sounds, ads, purchases.** The app plays no sounds. There are no ads and no purchases.

## App Store privacy details

**1.0 ships without analytics** (Bishal, 13 Dec 2026): the EAS production environment has no PostHog keys, so the app sends nothing. For 1.0, answer App Store Connect with **Data Not Collected** and the Play Data safety form with **no data collected or shared**. The public policy says the same. The tables below are for a later build that turns PostHog on; update the public page first if that happens.

Data is not linked to identity (there is no account) and is not used for tracking as Apple defines it (no advertising id, no data shared with data brokers).

| Category | Type | Used for |
| --- | --- | --- |
| Product interaction | Product interaction | Analytics. The allowlisted events above. |
| Identifiers | Device ID | Analytics. The random PostHog id stored on the phone. Not the advertising identifier. |

Do not declare contact info, location, purchases, browsing history, or crash data. This build does not turn exception autocapture on.

## Play Data safety

| Question | Answer |
| --- | --- |
| Does the app collect or share any of the required user data types? | Yes, in a store build with PostHog configured. No, in a build with no key. |
| App interactions | Collected, not shared. Analytics. Not optional for the player. Stored by PostHog. |
| Device or other IDs | Collected, not shared. The random analytics id. Not the advertising id. |
| Sold | No |
| Shared (transferred for a third party’s own use) | No. PostHog processes the events for Clockblind. |
| Encrypted in transit | Yes (HTTPS) |
| Users can request deletion | Deleting the app removes the on-device copy. PostHog events are anonymous. There is no account to delete. Say so in the form. |

No location, no financial info, no messages, no photos collected by the app (the share sheet is the operating system’s), no files, no calendar, no contacts, no health data.

## Before you submit

1. Check that <https://biszaal.github.io/clockblind/privacy/> loads (it goes live when `site/` reaches `main`), then paste it into App Store Connect and Play Console.
2. Set `EXPO_PUBLIC_POSTHOG_API_KEY` and `EXPO_PUBLIC_POSTHOG_HOST` in the EAS production environment, or update both forms to say no data is collected.
3. In the PostHog project, leave session replay off. The app also forces it off.
