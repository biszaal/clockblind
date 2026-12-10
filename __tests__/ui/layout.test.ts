import {
  BREAKPOINT_EXPANDED,
  BREAKPOINT_REGULAR,
  FILMING_TYPE_BOOST,
  MIN_TOUCH,
  TIKTOK_SAFE,
  clockFontSize,
  contentBox,
  contentMaxWidthFor,
  filmingTypeScale,
  layoutFor,
  mainButtonSizeFor,
  minTouchFor,
  orientationLockFor,
  scaleFont,
  scaleTextStyle,
  screenPadding,
  tiktokFilmingInsets,
  tiktokWindowInsets,
  tierFor,
  typeScaleFor,
  usesWideLayout,
} from '@/ui/layout';
import { type } from '@/ui/type';

const zero = { top: 0, right: 0, bottom: 0, left: 0 };

describe('tierFor', () => {
  it('splits phone, tablet portrait and a wide window', () => {
    expect(tierFor(0)).toBe('compact');
    expect(tierFor(390)).toBe('compact');
    expect(tierFor(BREAKPOINT_REGULAR - 1)).toBe('compact');
    expect(tierFor(BREAKPOINT_REGULAR)).toBe('regular');
    expect(tierFor(768)).toBe('regular');
    expect(tierFor(BREAKPOINT_EXPANDED - 1)).toBe('regular');
    expect(tierFor(BREAKPOINT_EXPANDED)).toBe('expanded');
    expect(tierFor(1366)).toBe('expanded');
  });
});

describe('layoutFor', () => {
  it('keeps a phone column at phone size', () => {
    const layout = layoutFor(390, 844);
    expect(layout.tier).toBe('compact');
    expect(layout.landscape).toBe(false);
    expect(layout.typeScale).toBe(1);
    expect(layout.contentMaxWidth).toBe(390);
    expect(layout.minTouch).toBe(MIN_TOUCH);
  });

  it('centres a wider column on an iPad and scales type up', () => {
    const portrait = layoutFor(834, 1194);
    expect(portrait.tier).toBe('regular');
    expect(portrait.typeScale).toBeGreaterThan(1);
    expect(portrait.contentMaxWidth).toBeLessThan(834);
    expect(portrait.minTouch).toBeGreaterThan(MIN_TOUCH);

    const landscape = layoutFor(1366, 1024);
    expect(landscape.tier).toBe('expanded');
    expect(landscape.landscape).toBe(true);
    expect(landscape.typeScale).toBeGreaterThan(portrait.typeScale);
    expect(landscape.contentMaxWidth).toBeLessThan(1366);
    expect(landscape.contentMaxWidth).toBeGreaterThan(portrait.contentMaxWidth);
  });

  it('treats a narrow Split View like a phone, not a stretched tablet', () => {
    const pane = layoutFor(375, 1024);
    expect(pane.tier).toBe('compact');
    expect(pane.contentMaxWidth).toBeLessThanOrEqual(375);
    expect(pane.typeScale).toBe(1);
  });

  it('survives a zero or junk size', () => {
    const layout = layoutFor(Number.NaN, Number.POSITIVE_INFINITY);
    expect(layout.width).toBe(0);
    expect(layout.height).toBe(0);
    expect(layout.tier).toBe('compact');
    expect(layout.minTouch).toBe(MIN_TOUCH);
  });
});

describe('scaling', () => {
  it('grows type and the minimum touch target with the tier, never under 44', () => {
    expect(typeScaleFor('compact')).toBe(1);
    expect(typeScaleFor('regular')).toBeGreaterThan(1);
    expect(typeScaleFor('expanded')).toBeGreaterThan(typeScaleFor('regular'));
    for (const tier of ['compact', 'regular', 'expanded'] as const) {
      expect(minTouchFor(tier)).toBeGreaterThanOrEqual(MIN_TOUCH);
    }
    expect(minTouchFor('expanded')).toBeGreaterThan(minTouchFor('compact'));
  });

  it('scales a text style and leaves scale 1 untouched', () => {
    expect(scaleTextStyle(type.body, 1)).toBe(type.body);
    const body = scaleTextStyle(type.body, 1.35);
    expect(body.fontSize).toBe(scaleFont(16, 1.35));
    expect(body.lineHeight).toBe(scaleFont(24, 1.35));
    const display = scaleTextStyle(type.display, 1.35);
    expect(display.fontSize).toBe(scaleFont(96, 1.35));
    expect(display.letterSpacing).toBe(Math.round(-4 * 1.35 * 10) / 10);
    expect(type.display.fontSize).toBe(96);
  });

  it('boosts type again while filming', () => {
    expect(filmingTypeScale(1.18, false)).toBe(1.18);
    expect(filmingTypeScale(1.18, true)).toBeCloseTo(1.18 * FILMING_TYPE_BOOST);
  });
});

describe('mainButtonSizeFor', () => {
  it('is the phone size on a phone and clearly larger on an iPad', () => {
    const phone = mainButtonSizeFor('compact', 320, 600);
    const tablet = mainButtonSizeFor('regular', 720, 900);
    const wide = mainButtonSizeFor('expanded', 960, 700);
    expect(phone).toBe(200);
    expect(tablet).toBeGreaterThan(phone);
    expect(wide).toBeGreaterThan(tablet);
    expect(wide).toBeGreaterThanOrEqual(300);
  });

  it('stays at least 44 pt and fits a short or narrow window', () => {
    expect(mainButtonSizeFor('expanded', 120, 400)).toBeGreaterThanOrEqual(MIN_TOUCH);
    expect(mainButtonSizeFor('expanded', 120, 400)).toBeLessThanOrEqual(120);
    expect(mainButtonSizeFor('compact', 390, 200, true)).toBeGreaterThanOrEqual(MIN_TOUCH);
    expect(mainButtonSizeFor('compact', 0, 0)).toBe(200);
  });

  it('grows a little further in filming mode when the box allows it', () => {
    const plain = mainButtonSizeFor('compact', 360, 640, false);
    const filming = mainButtonSizeFor('compact', 360, 640, true);
    expect(filming).toBeGreaterThan(plain);
  });
});

describe('clockFontSize', () => {
  it('keeps the phone digits and shrinks them to the column', () => {
    expect(clockFontSize(390, 1)).toBe(84);
    expect(clockFontSize(260, 1)).toBeLessThan(84);
    expect(clockFontSize(260, 1)).toBeGreaterThanOrEqual(MIN_TOUCH);
    expect(clockFontSize(900, 1.35)).toBe(scaleFont(84, 1.35));
  });
});

describe('TikTok insets', () => {
  it('keeps a phone window out of the bottom 20% and the right 15%', () => {
    const insets = tiktokWindowInsets(390, 844, { top: 47, right: 0, bottom: 34, left: 0 });
    expect(insets.top).toBeGreaterThanOrEqual(844 * TIKTOK_SAFE.top);
    expect(insets.right).toBeGreaterThanOrEqual(390 * TIKTOK_SAFE.right);
    expect(insets.bottom).toBeGreaterThanOrEqual(844 * TIKTOK_SAFE.bottom);
    expect(insets.left).toBeGreaterThanOrEqual(390 * TIKTOK_SAFE.left);
    expect(insets.top).toBeGreaterThanOrEqual(47);
    expect(insets.bottom).toBeGreaterThan(34);
  });

  it('centres a 9:16 frame when filming on a landscape iPad', () => {
    const width = 1366;
    const height = 1024;
    const insets = tiktokFilmingInsets(width, height, zero);
    const box = contentBox(width, height, insets);
    const frameWidth = height * (9 / 16);
    expect(insets.left).toBeGreaterThan(100);
    expect(insets.right).toBeGreaterThan(insets.left);
    expect(box.width).toBeLessThanOrEqual(frameWidth);
    expect(box.width).toBeCloseTo(frameWidth * (1 - TIKTOK_SAFE.left - TIKTOK_SAFE.right), 5);
    expect(insets.bottom).toBeGreaterThanOrEqual(height * TIKTOK_SAFE.bottom);
  });

  it('uses gutters for a plain screen and the window fractions when framed', () => {
    const plain = screenPadding(834, 1194, zero, 'plain', 28);
    expect(plain.left).toBe(28);
    expect(plain.top).toBe(12);
    const framed = screenPadding(390, 844, zero, 'window', 20);
    expect(framed.bottom).toBeCloseTo(844 * TIKTOK_SAFE.bottom);
    const filming = screenPadding(1366, 1024, zero, 'filming', 36);
    expect(filming.right).toBeGreaterThan(framed.right);
  });
});

describe('usesWideLayout', () => {
  it('is a single column until the content itself is wide', () => {
    expect(usesWideLayout(679)).toBe(false);
    expect(usesWideLayout(680)).toBe(true);
  });
});

describe('contentMaxWidthFor', () => {
  it('does not exceed the window', () => {
    expect(contentMaxWidthFor(320, 700, 'compact')).toBeLessThanOrEqual(320);
    expect(contentMaxWidthFor(1366, 1024, 'expanded')).toBeLessThan(1366);
    expect(contentMaxWidthFor(1366, 1024, 'expanded')).toBeGreaterThan(800);
  });
});

describe('orientationLockFor', () => {
  it('locks phones and unknown devices, and leaves tablets free', () => {
    expect(orientationLockFor('phone')).toBe('portrait');
    expect(orientationLockFor('unknown')).toBe('portrait');
    expect(orientationLockFor('tablet')).toBe('unlocked');
  });
});
