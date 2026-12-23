import type { TextStyle, ViewStyle } from 'react-native';

// Calm Noir phone app surfaces.
export const noir = {
  bg: '#0b0e13',
  card: '#161b24',
  ink: '#eef1f6',
  ink2: '#9aa3b2',
  // ink3 is the dimmest *text* tier — lightened from #6b7384 so body/caption text
  // clears WCAG AA (4.5:1) on both noir.bg and noir.card (it failed at ~4.06:1 / 3.63:1).
  ink3: '#828b9c',
  hairline: '#293142',
  indigo: '#2e3dff',
  // indigoSoft is the accent for *icons, bars, and borders* (non-text → 3:1).
  indigoSoft: '#5663ff',
  // indigoText is the same accent for *text* — lightened so indigo labels clear AA
  // (4.5:1) on dark surfaces, where indigoSoft only reaches ~3.3–4.3:1.
  indigoText: '#8c96ff',
  mint: '#10b5a4',
  mintSoft: '#4fd8c8',
  amber: '#f5a524',
  amberSoft: '#f7c46b',
  danger: '#ef4b5c',
  dangerSoft: '#ff8a93',
  // Icon tile of a gear source the rider has not selected.
  iconSurfaceMuted: '#1d222b',
  iconSurface: '#252d45',
  // Pressed-state fill for noir cards and CTAs.
  cardPress: '#232c3d',
  chartBorder: '#3b466b',
  chartGrid: '#38425b',
  chartInk: '#bcc7ff',
  // The background at 88 %: behind a short note that floats over scrolling content.
  bgVeil: 'rgba(11, 14, 19, 0.88)',
} as const;

/** Accents at low opacity over a card: a fill behind an icon or badge, or the border of a highlighted card. */
export const noirTint = {
  indigo: 'rgba(86, 99, 255, 0.14)',
  indigoStrong: 'rgba(86, 99, 255, 0.18)',
  indigoBorder: 'rgba(46, 61, 255, 0.4)',
  mint: 'rgba(16, 181, 164, 0.12)',
  amber: 'rgba(245, 165, 36, 0.16)',
  dangerBorder: 'rgba(239, 75, 92, 0.4)',
} as const;

/** Colours that belong to a provider, not to the app. */
export const providerBrand = { strava: '#fc4c02' } as const;

/**
 * The app's typeface. Embedded at build time by the `expo-font` plugin in
 * `app.config.ts` as one family with a face per weight (400-800), so a style
 * sets `fontWeight` and never names a face. Applied to every phone-app text by
 * `Text` / `TextInput` in `src/ui/components/Text.tsx`; the Watch keeps the
 * system font.
 */
export const noirFont = {
  family: 'Manrope',
} as const;

export const noirLayout = {
  screenGutter: 22,
  // Visible horizontal inset of a tappable list row card (History ride row):
  // the same on both sides. A trailing chevron uses `RowChevron`, which
  // compensates for its glyph's empty side so the right edge matches.
  rowInset: 20,
  cardRadius: 18,
  heroRadius: 24,
  iconRadius: 10,
  controlSize: 44,
  actionHeight: 56,
  pillRadius: 999,
} as const;

const noirPanel = {
  backgroundColor: noir.card,
  borderColor: noir.hairline,
  borderWidth: 1,
  borderRadius: noirLayout.cardRadius,
} as const;

const noirIcon = { backgroundColor: noir.iconSurface, borderRadius: noirLayout.iconRadius } as const;

export const noirSurface = {
  panel: noirPanel,
  // A panel that holds one settings row.
  rowPanel: { ...noirPanel, paddingVertical: 14, paddingHorizontal: 16 },
  hero: { ...noirPanel, backgroundColor: '#171e33', borderColor: '#334168', borderRadius: noirLayout.heroRadius },
  outline: { ...noirPanel, backgroundColor: noir.bg, borderColor: '#36405a' },
  selected: { backgroundColor: '#1b2342', borderColor: '#465886' },
  warning: { ...noirPanel, backgroundColor: '#251f16', borderColor: '#564624' },
  danger: { ...noirPanel, backgroundColor: '#2b1d26', borderColor: '#593440' },
  icon: noirIcon,
  // The leading icon of a list row.
  iconTile: { ...noirIcon, width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
} as const satisfies Record<string, ViewStyle>;

export const noirTypography = {
  title: {
    fontFamily: noirFont.family,
    color: noir.ink,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.65,
  },
  subtitle: { fontFamily: noirFont.family, color: noir.ink2, fontSize: 15, lineHeight: 21 },
  navigationTitle: {
    fontFamily: noirFont.family,
    color: noir.ink,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  // The first line of a list row or a card.
  rowTitle: { fontFamily: noirFont.family, color: noir.ink, fontSize: 15, fontWeight: '700' },
} as const satisfies Record<string, TextStyle>;

export const noirGlass = {
  neutral: { tint: '#26304c70', fallback: '#1b2234', border: '#aeb9d04a' },
  primary: { tint: '#424ac0a0', fallback: '#3b438f', border: '#a7b3ff85' },
  danger: { tint: '#50283780', fallback: '#362633', border: '#c98e9a6b', ink: '#ffc9cb' },
  selection: { fill: '#a5adfa2e', border: '#c7ccff42', ink: '#d8deff' },
  lens: { fill: 'rgba(255, 255, 255, 0.12)', border: 'rgba(255, 255, 255, 0.46)' },
} as const;

export const noirPillTones = {
  good: { bg: noirTint.mint, fg: noir.mintSoft, dot: noir.mint },
  working: { bg: 'rgba(245, 165, 36, 0.12)', fg: '#f7c065', dot: noir.amber },
  action: { bg: 'rgba(245, 165, 36, 0.12)', fg: '#f7c065', dot: noir.amber },
  attention: { bg: 'rgba(239, 75, 92, 0.14)', fg: '#f4818d', dot: noir.danger },
  inactive: { bg: 'rgba(255, 255, 255, 0.04)', fg: noir.ink3, dot: '#4a5260' },
} as const;
