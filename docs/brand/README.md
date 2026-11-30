# Clockblind brand

Mark: **A, Blindfold dial**. A stopwatch with a green band tied across its face, chosen 25 Nov 2026. The exploration (three directions, tokens and screen mockups) lives on the Clockblind design canvas.

## Files

| Master (SVG) | Renders to | Used by |
| --- | --- | --- |
| `clockblind-icon.svg` | `assets/images/icon.png` (1024, opaque RGB), `favicon.png` (48) | iOS and Android legacy app icon, web |
| `clockblind-android-foreground.svg` | `assets/images/android-icon-foreground.png` (1024) | Android adaptive icon, on `#0F1512` |
| `clockblind-android-monochrome.svg` | `assets/images/android-icon-monochrome.png` (1024) | Android 13+ themed icon |
| `clockblind-splash.svg` | `assets/images/splash-icon.png` (512) | Splash, light mode, on `#EEF4F0` |
| `clockblind-splash-dark.svg` | `assets/images/splash-icon-dark.png` (512) | Splash, dark mode, on `#0F1512`; also the glyph on dark |

Edit the SVGs, then run `npm run brand` to regenerate every PNG. The icon SVG must fill its whole square, because the script refuses to write an iOS icon with transparent pixels.

The mark is drawn in a 100-unit space: crown, stem, dial (r 28, stroke 5), hand, and a band rotated −8°. A mask cuts a 3-unit gap around the band. On Android the mark is scaled to 0.6 so it stays inside the adaptive icon's 66% safe zone.

## Tokens

Code: `src/ui/theme.ts`.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| ground | `#0F1512` | `#EEF4F0` | Screen background |
| surface | `#17201B` | `#E2EBE5` | Raised controls, hidden-digit blocks |
| raised | `#26362E` | `#D3DFD8` | Second raise, "Good" grade |
| line | `#26332D` | `#D3DFD8` | Dividers |
| lineStrong | `#3A4A42` | `#B5C6BC` | Badge and secondary button outlines |
| text | `#EAF2ED` | `#0F1512` | Body text |
| muted | `#93A69C` | `#55665D` | Secondary text (7.2:1 dark, 5.5:1 light) |
| accent | `#4CB782` | `#4CB782` | Main button, "Dead on". The only accent |
| onAccent | `#0F1512` | `#0F1512` | Text on accent (7.4:1) |
| accentText | `#4CB782` | `#1F7A4D` | Accent as text (4.7:1 on light) |

Type: Geist (UI) and Geist Mono (every digit, tabular). The big timer digits don't scale with Dynamic Type; all other text does.

Motion: Reanimated springs (stiffness about 100, damping about 20), on transform and opacity only.

Rules: one accent; no pure black; no emoji; grades differ by lightness, not hue.
