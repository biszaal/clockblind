import { useWindowDimensions, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettings } from '@/settings/SettingsProvider';

/** Window widths. A phone in portrait stays under 600; an iPad portrait is wider. */
export const BREAKPOINT_REGULAR = 600;
export const BREAKPOINT_EXPANDED = 1024;

/** Smallest control size, in points. Apple's minimum. */
export const MIN_TOUCH = 44;

/**
 * Fractions of a 9:16 frame that TikTok covers: status and username at the top,
 * the caption bar along the bottom, and the like, comment and share buttons on
 * the right. The left inset is only breathing room.
 */
export const TIKTOK_SAFE = {
  top: 0.08,
  right: 0.15,
  bottom: 0.2,
  left: 0.04,
} as const;

/** Extra type size while Filming mode is on, on top of the tablet scale. */
export const FILMING_TYPE_BOOST = 1.15;

const NINE_BY_SIXTEEN = 9 / 16;

export type Tier = 'compact' | 'regular' | 'expanded';
export type DeviceKind = 'phone' | 'tablet' | 'unknown';
export type OrientationPolicy = 'portrait' | 'unlocked';
export type FrameMode = 'plain' | 'window' | 'filming';

export type Insets = { top: number; right: number; bottom: number; left: number };

export type Layout = {
  width: number;
  height: number;
  tier: Tier;
  landscape: boolean;
  typeScale: number;
  contentMaxWidth: number;
  gutter: number;
  minTouch: number;
};

function finite(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function tierFor(width: number): Tier {
  if (width >= BREAKPOINT_EXPANDED) {
    return 'expanded';
  }
  return width >= BREAKPOINT_REGULAR ? 'regular' : 'compact';
}

export function typeScaleFor(tier: Tier): number {
  if (tier === 'expanded') {
    return 1.35;
  }
  return tier === 'regular' ? 1.18 : 1;
}

export function minTouchFor(tier: Tier): number {
  if (tier === 'expanded') {
    return 56;
  }
  return tier === 'regular' ? 52 : MIN_TOUCH;
}

/** Centred column. Wide windows keep a margin instead of stretching a phone column edge to edge. */
export function contentMaxWidthFor(width: number, height: number, tier: Tier): number {
  const w = finite(width);
  if (tier === 'compact') {
    return Math.min(w, 480);
  }
  if (tier === 'regular') {
    return Math.min(w, height > width ? 720 : 840);
  }
  return Math.min(w, height > width ? 840 : 960);
}

export function gutterFor(tier: Tier): number {
  if (tier === 'expanded') {
    return 36;
  }
  return tier === 'regular' ? 28 : 20;
}

export function layoutFor(width: number, height: number): Layout {
  const safeWidth = finite(width);
  const safeHeight = finite(height);
  const tier = tierFor(safeWidth);
  return {
    width: safeWidth,
    height: safeHeight,
    tier,
    landscape: safeWidth > safeHeight,
    typeScale: typeScaleFor(tier),
    contentMaxWidth: contentMaxWidthFor(safeWidth, safeHeight, tier),
    gutter: gutterFor(tier),
    minTouch: minTouchFor(tier),
  };
}

/**
 * Phones lock upright. Tablets stay unlocked: iPad multitasking needs every
 * orientation, and a runtime lock does not stick unless the app is full screen.
 */
export function orientationLockFor(kind: DeviceKind): OrientationPolicy {
  return kind === 'tablet' ? 'unlocked' : 'portrait';
}

export function filmingTypeScale(typeScale: number, filming: boolean): number {
  return filming ? typeScale * FILMING_TYPE_BOOST : typeScale;
}

export function scaleFont(size: number, scale: number): number {
  return Math.round(size * scale);
}

export function scaleTextStyle<T extends TextStyle>(style: T, scale: number): T {
  if (scale === 1) {
    return style;
  }
  return {
    ...style,
    fontSize: typeof style.fontSize === 'number' ? scaleFont(style.fontSize, scale) : style.fontSize,
    lineHeight: typeof style.lineHeight === 'number' ? scaleFont(style.lineHeight, scale) : style.lineHeight,
    letterSpacing:
      typeof style.letterSpacing === 'number' ? Math.round(style.letterSpacing * scale * 10) / 10 : style.letterSpacing,
  };
}

/** Safe insets for the whole window. Used on the play screens: the round, the result and party play. */
export function tiktokWindowInsets(width: number, height: number, safe: Insets): Insets {
  const w = finite(width);
  const h = finite(height);
  return {
    top: Math.max(safe.top, h * TIKTOK_SAFE.top),
    right: Math.max(safe.right, w * TIKTOK_SAFE.right),
    bottom: Math.max(safe.bottom, h * TIKTOK_SAFE.bottom),
    left: Math.max(safe.left, w * TIKTOK_SAFE.left),
  };
}

/**
 * Filming mode centres a 9:16 frame in the window, then applies the same
 * fractions inside that frame. A landscape iPad recording cropped to 9:16
 * still keeps the clock and the result out of the overlays.
 */
export function tiktokFilmingInsets(width: number, height: number, safe: Insets): Insets {
  const w = finite(width);
  const h = finite(height);
  let frameWidth = w;
  let frameHeight = h;
  let offsetX = 0;
  if (h > 0 && w / h > NINE_BY_SIXTEEN) {
    frameHeight = h;
    frameWidth = h * NINE_BY_SIXTEEN;
    offsetX = (w - frameWidth) / 2;
  }
  return {
    top: Math.max(safe.top, frameHeight * TIKTOK_SAFE.top),
    right: Math.max(safe.right, offsetX + frameWidth * TIKTOK_SAFE.right),
    bottom: Math.max(safe.bottom, frameHeight * TIKTOK_SAFE.bottom),
    left: Math.max(safe.left, offsetX + frameWidth * TIKTOK_SAFE.left),
  };
}

export function screenPadding(
  width: number,
  height: number,
  safe: Insets,
  mode: FrameMode,
  gutter: number,
): Insets {
  if (mode === 'filming') {
    return tiktokFilmingInsets(width, height, safe);
  }
  if (mode === 'window') {
    return tiktokWindowInsets(width, height, safe);
  }
  return {
    top: safe.top + 12,
    bottom: safe.bottom + 12,
    left: Math.max(gutter, safe.left),
    right: Math.max(gutter, safe.right),
  };
}

export function contentBox(width: number, height: number, padding: Insets): { width: number; height: number } {
  return {
    width: Math.max(0, finite(width) - padding.left - padding.right),
    height: Math.max(0, finite(height) - padding.top - padding.bottom),
  };
}

/** Wide enough for a side-by-side clock and stop button, or a two-column home. */
export function usesWideLayout(contentWidth: number): boolean {
  return contentWidth >= 680;
}

/**
 * Stop-button diameter. Tablets get a much larger button. It shrinks only when
 * the window (a narrow Split View, for example) cannot hold the preferred size,
 * and it never goes under 44 pt.
 */
export function mainButtonSizeFor(
  tier: Tier,
  contentWidth: number,
  contentHeight: number,
  filming = false,
): number {
  const base = tier === 'expanded' ? 320 : tier === 'regular' ? 280 : 200;
  const desired = filming ? base * FILMING_TYPE_BOOST : base;
  const capW = contentWidth > 0 ? contentWidth * 0.78 : desired;
  const capH = contentHeight > 0 ? contentHeight * 0.5 : desired;
  return Math.round(Math.max(MIN_TOUCH, Math.min(desired, capW, capH)));
}

/** Running-clock digits. Capped so "10.00" fits the column it is drawn in. */
export function clockFontSize(contentWidth: number, scale: number): number {
  const desired = scaleFont(84, scale);
  if (contentWidth <= 0) {
    return desired;
  }
  return Math.max(MIN_TOUCH, Math.min(desired, Math.round(contentWidth * 0.24)));
}

export function useLayout(): Layout {
  const { width, height } = useWindowDimensions();
  return layoutFor(width, height);
}

export function useScreenFrame(framed: boolean) {
  const layout = useLayout();
  const safe = useSafeAreaInsets();
  const { settings } = useSettings();
  const mode: FrameMode = settings.filmingMode ? 'filming' : framed ? 'window' : 'plain';
  const padding = screenPadding(layout.width, layout.height, safe, mode, layout.gutter);
  const box = contentBox(layout.width, layout.height, padding);
  return {
    layout,
    mode,
    padding,
    filming: settings.filmingMode,
    contentWidth: Math.min(layout.contentMaxWidth, box.width),
    contentHeight: box.height,
  };
}
