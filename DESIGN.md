# Omni Bike Brand

Omni Bike is an indoor cycling app. Visual tone: modern, athletic, premium, friendly. Reference quality bar: Strava and Apple Fitness — restrained, not gamified.

`src/ui/theme.ts` is the canonical token sheet and this file mirrors it. The app has one theme, **Calm Noir** (dark): no light variant, and no component takes a theme prop.

## Calm Noir tokens

`src/ui/theme.ts → noir` is canonical; this mirrors the text-bearing tokens and the
**text-vs-accent split** that keeps dark-surface labels at WCAG AA (≥ 4.5:1). Ratios below are
against `noir.bg` (`#0b0e13`) / `noir.card` (`#161b24`).

| Token | Hex | Usage | Ratio bg / card |
|---|---|---|---|
| `ink` | `#eef1f6` | Headlines, primary text | 17.1 / 15.3 |
| `ink2` | `#9aa3b2` | Secondary text, body copy | 7.6 / 6.8 |
| `ink3` | `#828b9c` | Dimmest **text** tier — captions, sub-labels, units, placeholders | 5.6 / 5.0 |
| `indigoSoft` | `#5663ff` | Indigo accent for **icons, bars, borders** (non-text → 3:1) | — |
| `indigoText` | `#8c96ff` | Indigo accent for **text** — selected names, links, secondary-button labels, active tab | 7.3 / — |

**Rules:**
- Indigo **text** uses `indigoText`; `indigoSoft` is icons/accents only (it reaches only
  ~3.3–4.3:1 as text on dark and fails AA). Icons/bars stay on `indigoSoft`.
- `ink3` is the *dimmest legible text*. Anything that needs to be dimmer must be decorative
  (e.g. a status dot), never text.

## Phone surfaces, navigation, and training

Use `noirTypography` for page and navigation headings and `noirLayout` for screen gutters and control sizes. Use `noirSurface.panel` for opaque cards with an 18 pt radius and a thin border, `noirSurface.hero` for major panels with a 24 pt radius, and `noirSurface.iconTile` for the leading icon of a list row. Apply the shared outline, selected, warning, and danger surfaces where their roles match. `noirSurface.rowPanel` is a panel holding one settings row, and `noirTypography.rowTitle` (15 pt, 700) is the first line of any list row or card.

A colour is always a token from `src/ui/theme.ts`; ESLint reports a hex or `rgba()` literal anywhere else in the app. An accent at low opacity (an icon's fill, a badge, a highlighted border) is a `noirTint`. A provider icon always takes app colours, never its brand's.

`GlassBackground` uses iOS Liquid Glass where available and the opaque `noirGlass` colors elsewhere. Use it for the tab bar, back controls, and filled `ActionButton` variants. Use the same pill shape for outline actions. Standard actions are at least 56 pt high and compact actions are at least 44 pt high. The floating bar keeps Home, History, and Settings visible throughout those sections. Its selection slides for 310 ms while the tab content shifts and fades for 250 ms. Reduce Motion disables both transitions.

Keep Training outside the tabs. Show the ready panel and device status before a connected ride starts. In an active ride, place elapsed time and one reading above the full-width chart of the featured metric (Power by default; the rider picks Power, Heart rate, Cadence or Speed), with the other live metrics, distance, and energy below. The chart shows the last 60 active seconds available in the current app session. A missing reading leaves a gap. A valid 0 reading (0 W, 0 rpm, 0 km/h) stays on the baseline. Keep Pause, Resume, and Finish within reach above the safe area.

## Typography

Family: **Manrope** (Google Fonts, OFL), weights 400, 500, 600, 700 and 800, chosen in the
featured-metric mockups (`design-mockups/app/mockup-font.js`). The Apple Watch keeps the system font.

How it reaches every screen:

- **Embedded, not loaded.** The `expo-font` plugin in `app.config.ts` builds the five faces from
  `@expo-google-fonts/manrope` into the app as one family, `Manrope`. A style sets `fontWeight` and
  never names a face (`Manrope_700Bold` is wrong). Adding a weight means adding its face to
  `MANROPE_FACES` and rebuilding the native app.
- **The iOS project is tracked, so the plugin's output is applied by hand.** Prebuild would replace
  `ios/` (and the Watch target with it), so a new face also goes into
  `ios/omnibikern.xcodeproj/project.pbxproj` (file reference, `Resources` group, the app target's
  Resources build phase) and `UIAppFonts` in `ios/omnibikern/Info.plist`, the same entries the plugin
  generates.
- **One token.** `noirFont.family` in `src/ui/theme.ts`; `noirTypography` styles include it.
- **One component.** Import `Text` and `TextInput` from `src/ui/components/Text`, never from
  `react-native`. They apply the family and layer the caller's style on top, because React Native
  has no app-wide default font. ESLint (`no-restricted-imports`) fails any app file that imports
  them from `react-native`; tests are exempt.
- **Navigator text** (native headers, back titles) gets the family from `navigationTheme.fonts` in
  `app/_layout.tsx`.
- **Numbers** that update live keep `fontVariant: ['tabular-nums']`, which Manrope supports, so
  digits don't shift width.

| Role | Size | Weight | Line height | Letter spacing |
|---|---|---|---|---|
| Display | 44 | 800 (heavy) | 1.1 | -0.01em |
| Title | 30 | 800 (heavy) | 1.1 | -0.01em |
| H2 | 20 | 700 (bold) | 1.25 | — |
| H3 | 18 | 700 (bold) | 1.3 | — |
| Body | 16 | 400 | 1.4 | — |
| Body sm | 15 | 400 | 1.47 | — |
| Meta | 14 | 400 | 1.55 | — |
| Caption | 13 | 400 | 1.38 | — |
| Micro label | 12 | 700 | — | 0.6px (uppercase) |

## Spacing

Observed scale from existing screens. Use these step values rather than ad-hoc numbers.

`4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32`

Larger paddings used at screen scaffolding edges: `60` (top inset), `80` / `152` (bottom safe-area).

### Content column

Every screen has one content column, inset by **`noirLayout.screenGutter` (22)** from both screen
edges. Cards, full-width buttons and add tiles (`AddGearTile`, `fullWidth` `ActionButton`) span the
whole column: never give one an extra horizontal margin, or it reads as misaligned with the cards
around it. The glass header (`GlassScreenHeader`) uses the same gutter, so its back button lines up
with the column's left edge. Text that sits outside a card (section labels, a screen's intro line) is
indented **4** from the column edge, the same for all of it on a screen.

### Row inset

A tappable list-row card (History ride row, and every new row of that kind) is inset by
**`noirLayout.rowInset` (20)** on **both** sides, and the inset is judged by what the eye sees, not
by the padding numbers. A trailing chevron is always **`RowChevron`** (`src/ui/components/RowChevron.tsx`),
never a bare `Ionicons chevron-forward`: the glyph's box has ~31 % empty space on its right, so a bare
chevron makes the right margin look wider than the left. `RowChevron` pulls the glyph right by that
empty side so its stroke ends exactly at the inset and the row reads as equally inset left and right.
A swipeable row's resting peek (`SwipeableRow`) is made by ending the card short of the right edge,
never by sliding the card left: the row clips its content, so a slide would cut into the left inset.

## Radii

| Token | Value | Usage |
|---|---|---|
| xs | 12 | Inline chip |
| sm | 14 | Compact tile, micro card |
| md | 16 | Metric tile, callout, history row, summary strip |
| lg | 20 | Input, device row, tab bar |
| xl | 24 | Section card |
| 2xl | 28 | Hero card |
| pill | 999 | Action buttons, status pills |

## Device & Connection Status Vocabulary

Canonical, app-wide status labels for devices and HR sources — defined once in
`src/types/deviceStatus.ts` (`DeviceStatus` + `DEVICE_STATUS_LABELS`) and rendered
identically on every surface (Home, Settings, Training). **One label per state; never invent
ad-hoc wording.** Always rendered as a color-coded **status pill** (`StatusPill` — see below),
never as plain `Name · Status` text. The device name and its status never share a single line.

| State | Label | Meaning |
|---|---|---|
| `notSetUp` | Not set up | no device saved / paired |
| `connecting` | Connecting... | BLE attempt in flight, or watch ride waking (before the first sample) |
| `ready` | Ready | usable (idle) / live-streaming (in-workout) |
| `paused` | Paused | active workout, source intentionally paused |
| `noSignal` | No signal | locked source, no fresh data for >15 s |
| `unavailable` | Unavailable | configured but not currently available |
| `watchAvailable` | Watch available | live companion status permits a heart-rate check |
| `watchSetup` | Health setup | Watch Health access needs attention |
| `openWatch` | Check Watch | companion installed, live readiness still unverified |
| `off` | Off | the rider chose to record without a heart-rate source |

In-workout the HR tile resolves `paused → ready → connecting → noSignal` (state machine in
`hrStatus.ts`); idle readiness uses the live reports for each source (Watch Health access and companion presence,
BLE strap link, bike FTMS link). Integration links (**Strava**, **Apple Health**) use
**Connected / Not connected** — a separate account-linking domain, deliberately NOT part of this
device vocabulary. Apple Health adds a third state, **Access needed**, when it is connected but
iOS withholds a core write grant: the label takes the `action` tone (amber, a step to take), the
onboarding row is not ready, and Settings swaps Disconnect for **Fix** and shows a one-line hint
with Disconnect beneath it.

**What the rider rode is a ride.** Every text the rider sees or hears says "ride", never "workout" or
"session". "Workout" is Apple's word and stays only where the text is about theirs: Health access, a ride
saved to Apple Health as a workout, and the workout or session Apple Watch runs.

## Status Pill (`StatusPill`)

The single component for rendering any `DeviceStatus` on a read-only surface
(`src/ui/components/StatusPill.tsx`): a pill with a colored dot and the `deviceStatusLabel` text on a
tinted background, drawn by `TonePill`. Each status maps to one of five **tones** via
`deviceStatusTone(status)` (`src/types/deviceStatus.ts`); the tone resolves to `noirPillTones`
(`src/ui/theme.ts`), with no raw hex in the component.

| Tone | Statuses | Background | Text | Dot | Reads as |
|---|---|---|---|---|---|
| `good` | `ready` | `rgba(16, 181, 164, 0.12)` | `#4fd8c8` (mintSoft) | `#10b5a4` (mint) | usable / live |
| `working` | `connecting` | `rgba(245, 165, 36, 0.12)` | `#f7c065` (amber light) | `#f5a524` (amber), **pulses** | in progress |
| `action` | `openWatch`, `watchSetup` | `rgba(245, 165, 36, 0.12)` | `#f7c065` (amber light) | `#f5a524` (amber), static | rider has a step to take; not a fault |
| `attention` | `noSignal` | `rgba(239, 75, 92, 0.14)` | `#f4818d` (coral light) | `#ef4b5c` (coral) | needs a look |
| `inactive` | `unavailable`, `paused`, `notSetUp` | `rgba(255, 255, 255, 0.04)` | `#828b9c` (ink3) | `#4a5260` (dim) | not active |

- Only `connecting` animates — the dot pulses (opacity loop, `react-native-reanimated`). All other
  states render a static dot.
- a11y: the label text carries the status for screen readers; the dot is decorative. Callers may
  pass `accessibilityLabel` for extra context (e.g. the device name).
- **One chip everywhere.** Used by the Home gear chips, the
  Settings `GearCard` / `SwipeableGearRow` (on a swipeable row it yields to the inline **Connect** chip
  while the device is disconnected, returning once `Ready`), and the Training `ConnectionFooter`
  (Smart Bike + Heart Rate rows). Never
  re-style the status inline — always render `StatusPill`. In particular, never show status as plain
  `Name · Status` text: the device name and its status never share a single line.

## Home (`HomeScreen`)

Home follows the Training glass language (mockup
`design-mockups/app/screen-restyle-home-B-this-week.html`, **Direction B "This week"**):

- **Interrupted ride** (`InterruptedSessionCard`) - a `noirSurface.warning` card above the week, only
  while a ride from an earlier launch is still open: its time, distance and kcal, with `Resume` and
  `Discard`. When either one does not work the card stays and an alert says why: `Couldn’t Resume Ride`
  tells an open ride (`Another ride is still open. Finish or discard it in Training first.`) from a
  storage error that is worth another try, and `Couldn’t Discard Ride` is always the latter.
- **Week headline** (`WeekHero`) - no card: a chart-ink `This week` label row with the range
  caption (`Dec 14 - 20`, a plain hyphen; both months across a month boundary), the week's
  distance at 64 pt + `km`, a `3 rides · 2h 06m` line, and one bar per day, Monday first. Ridden
  days are `chartInk` bars scaled to the longest day, today's letter is `chartInk`, future days use
  `noir.hairline`. The pure `deriveWeekSummary(sessions, now)` counts a ride on its local start
  day; `useWeekSummary` reads it again on every focus.
- **Gear chips** (`GearChip`) - two half-width `noirSurface.panel` tiles under **Your gear** +
  `Manage`: the Smart Bike and **only the heart-rate source the next ride will use**
  (`deriveHrChip` from `effectivePrimary`: Apple Watch, the saved strap, or a muted
  `No sensor yet`). Each shows an outline icon in `chartInk` (muted `ink3`), the name, and a noir
  `StatusPill` on its own row (a half-width chip is too narrow for both). Picking between sources
  stays in Settings.
- **Latest ride** (`LatestRideRow`) - one tappable panel row: date, `km · time · kcal` in `ink3`,
  and a `RowChevron`; `No rides yet` panel before the first ride.
- **Start** floats in glass above the tab bar (`ActionButton` primary, full width; `Resume Ride`
  during a ride; neutral `Set up your Smart Bike` with no bike). While Start is disabled, a short
  note on a `noir.bgVeil` pill says why (`<bike> not connected`, `Reconnecting <bike>…`), and the
  Watch-started ride's `Open Training to start the ride.` sits in the same place. The scroll
  content pads by the action's measured height so the last row clears it.

## Gear / HR-Source Tiles

Pattern for device & HR-source rows in Settings → "My Gear" — the icon-led **`GearCard`**
(`src/ui/components/GearCard.tsx`) for selection-only rows, and **`SwipeableGearRow`**
(`src/features/settings/components/SwipeableGearRow.tsx`, the same `GearIdentity` wrapped in a swipe row) for
rows that also manage a device. Rendered in Calm Noir under flat section labels
(`SectionLabel` / `Eyebrow`, no `SectionCard` box). One tile per device (never list a device twice).
Each tile shows a **leading Ionicons icon box** (as Home's gear chips do), the device **name**,
a **`kind`** sub-label, and a right-pinned **`StatusPill`**. The selected HR
source's kind reads **Heart rate · Selected**; other sources read **Heart rate · Not selected**.
Selection is a separate cue alongside the accent styling, never a readiness status. The
trainer device is labelled **Smart Bike** everywhere it appears (Home card title, this section's
label, the Training connection footer). Two distinct interactions, two distinct affordances:

- **Selection** (HR sources only): tap the row body → it becomes the primary source. On the plain
  `GearCard` (Apple Watch) this shows as a **4px leading accent bar** (`indigo`) + `noirSurface.selected`
  tint + `indigoText` name; on a swipeable row (the strap) the leading bar is dropped — a left-swipe
  would clip it — so selection reads via the tint + `indigoText` name. **No radio.**
  Exactly one HR source selected at a time. a11y: role `button` and `accessibilityState={{ selected }}`. When at least
  one source is available and the user hasn't picked one, the selected tile is the **effective
  default** — the priority-ranked fallback `watch → bluetooth` (`resolveEffectivePrimary`). Watch
  candidacy is **platform-based**, so a watch-capable iPhone defaults to **Apple Watch** (rendered
  `Unavailable` until the companion connects) rather than showing nothing. Only when the platform has
  no Watch *and* no saved strap is there **no HR source** — the Heart-Rate status then reads
  **Not set up** (the "Add Bluetooth HR" CTA is the path forward). A primary that loses its backing
  device (e.g. a forgotten Bluetooth strap) falls back to that default.
- **Management** (only rows with actions — the Smart Bike and a saved Bluetooth strap): a **left-swipe**
  reveals **Replace · Forget** behind the row (`SwipeableGearRow` → `SwipeableRow`; Calm Noir "D4b").
  A persistent `‹‹` handle + a slim trailing peek cue the gesture; the calm `Replace` (indigo) sits at
  the swipe edge, the destructive `Forget` (red) tucked deeper. **Connect is inline** — a trailing chip
  while the device is disconnected (`Connect` / disabled `Connecting…`), swapped for the `Ready`
  `StatusPill` once connected. The action buttons stay **mounted** behind the row (revealed by swipe),
  so they're reachable by VoiceOver/keyboard without the pointer-only gesture; destructive actions keep
  their `Alert` confirm. Motion is RN-core `Animated` + `PanResponder` (no `react-native-gesture-handler`);
  the responder refuses termination once a horizontal swipe is claimed so the enclosing `ScrollView`
  can't steal it and snap the row shut.
- Rows with nothing to manage (**Apple Watch**) are the plain, selection-only **`GearCard`** — no swipe, no handle.
- The **Smart Bike** row is **not selectable** (no accent bar) and has **no chevron/expand** — its only
  affordances are the inline Connect chip and the swipe management.
- **Empty slots use `AddGearTile`** (`src/features/settings/components/AddGearTile.tsx`) — a full-width outlined
  tap-to-add tile with an indigo plus icon and label.
  The no-bike state is **＋ Set Up Smart Bike**. (The no-strap HR state still uses the plain
  full-width **Add Bluetooth HR** `ActionButton`.)

## History list

History (`src/features/history/`, mockup `design-mockups/app/screen-06-history.html`) is fully Calm Noir.

- **Screen head** — in-screen `History` title + `Your completed rides.` subline (the tab uses
  `headerShown: false`); the screen owns its `SafeAreaView` over `noir.bg`.
- **Summary strip** (`HistorySummaryStrip`) — one `noir.card` strip split into three hairline-divided
  cells (`This Month` rides · `Distance` km · `Time`), aggregated over the **current calendar month**
  via the pure `deriveHistorySummary(sessions, now)`.
- **History row** (`WorkoutHistoryListItem`) — `noirSurface.panel`, showing date
  (`Sat, May 30`) + a compact metrics line (`18.4 km · 1h 2m · 512 kcal`), provider icons, and a
  trailing `RowChevron`, inset by `noirLayout.rowInset` on both sides (see Row inset). Wrapped in **`SwipeableRow`** (`src/ui/components/SwipeableRow.tsx`): **tap** opens
  the ride summary; **swipe left** reveals **Delete** — the canonical delete interaction. A slim red
  peek cues it (peek-only, no persistent handle, so it doesn't fight the forward chevron). Long-press
  still deletes too, and Delete stays exposed to assistive tech via an `accessibilityActions`
  "Delete ride" action (VoiceOver rotor) plus the always-mounted action button, so it isn't pointer-only.
  A confirmed Delete of a ride whose upload still runs keeps the ride and shows `Upload In Progress`.
- **Provider status icons** (`ProviderStatusIcons`) — every row shows *all* known providers using
  their real glyphs (Strava `FontAwesome5 strava`, Apple Health `Ionicons heart`) but recoloured to
  the app palette: **`noir.mintSoft` when synced, `noir.ink3` when not**. Brand colours (e.g. Strava
  orange `#FC4C02`) are never used — the colour means "synced / not synced", not the brand.

## Localization

Startup and error recovery, tab titles, Welcome, demo entry points and the entire preview
follow the app language. Live Training and saved summaries stay in US English alongside
History until those screens are migrated together.

Settings shows a collapsible App language row with the current flag and language name.
Expand it to see one row per available language, with a checkmark by the active option.
The demo offers **English** and **Polish**. Choosing an option collapses the list.
Until the rider chooses a language, use the primary system language if supported and
English otherwise. Format demo numbers using the selected catalog so choosing the same
language never changes the decimal separator. A selection takes effect immediately and persists across launches,
including a tap on the currently selected language. Only released languages are available
in production. Hide the selector when only one language is available.

Keep the same metric identifiers, units, clock and sample values across languages. Use
localized decimal punctuation and compact durations. Translate whole announcements, chart
captions and accessible labels. Leave product and device names intact. A language change
preserves the current playback time, pause state and selected metric.

## Ride preview

- Welcome and an empty Home show the Zipro Rave sample with a full minute of power and
  `Try the demo`. On Home it replaces the empty week and latest ride only before any bike or ride,
  while idle with no interrupted ride or pending start. Wait for successful gear and history
  reads before offering the sample. Withhold empty panels while these reads are pending. The compact card leaves room for gear.
  Settings offers the demo again while idle. If a real ride starts or awaits a Watch decision, the
  preview yields to a link to Training (or back to setup during onboarding). Hide the demo on
  Welcome too. A cancelled start restores the recap or the paused sample at the same metric and time.
- `/ride-preview` opens before or after onboarding. Its glass header always says `Zipro Rave · Demo`.
  Play the last 30 seconds of a simulated two-minute ride with Training's picker, readings and chart.
  Wait for the current Reduce Motion setting before autoplay. Open paused if enabled or unreadable.
  Enabling it mid-demo pauses playback. The rider can resume manually. Keep the metric choice and
  playback position local. Announce both the recap and a real ride interrupting the preview.
- `Summary` skips to the full sample recap. The same recap opens at the end, with `Replay` and
  `Done`. No gear status, save, delete or upload controls. Back and Done return to the caller.

## Training dashboard

Training is a pushed screen with a dark safe area and a pinned bottom action bar. Before the ride it
has the shared glass back control; during a ride the metric picker takes the header's place and Back
is the system gesture (the ride is global and keeps running).

- **Ready to Ride** uses the indigo hero and the device rows from `ConnectionFooter`. A disconnected bike shows the setup callout.
- **Featured metric picker** (`FeaturedMetricPicker`, mockup
  `design-mockups/app/screen-04-training-hero-B-glass.html`): a glass segmented control (`GlassBackground`)
  with Power, Heart rate, Cadence and Speed as VoiceOver tabs. The selection lens is a plain
  `noirGlass.selection` view, never glass on glass. Tap picks a metric. Press and hold (180 ms) or drag
  lifts the lens: it grows past the bar, follows the finger, magnifies the label under it and springs
  onto that metric on release. Reduce Motion keeps the lens flat and moves it without a spring. The
  choice is an app preference (`featuredMetric`), remembered between rides; Power is the default.
- **Active and paused rides** show elapsed time and one reading in `RideReadings` (heart rate, or Power
  while heart rate is featured), the featured metric in a full-width `LiveMetricChart` (label, 64 pt
  number, 60 s chart with no card around it), and four cards in `SecondaryMetricsGrid` (speed, cadence,
  distance, energy). Featuring Cadence or Speed puts Power in that metric's card, so each live metric is
  on screen once. A paused ride reads `Elapsed · Paused` in `noir.amberSoft` on the timer, announced to
  VoiceOver.
- **Chart scale:** Power, Cadence and Speed start at 0 on round steps (80 W, 30 rpm, 10 km/h). Heart rate
  floats around the readings (at least a 40 bpm band) so changes stay visible. A last minute with no
  reading says why in the chart: `No power reading`, `No reading from the bike`, or for heart rate
  `Riding without heart rate`, `Heart rate not set up`, `No heart rate signal`.
- **Connection footer** (`ConnectionFooter`) — the canonical status surface: a Smart Bike row and a
  Heart Rate row, each `name` + right-pinned `StatusPill`.
- **Controls** (`RideControls`) — phase-driven `ActionButton`s: `Start Ride`
  (idle, disabled until the bike is connected) → `Pause` + `Finish` (active) → `Resume` + `Finish`
  (paused). When the bike drops while idle/paused, a `DisconnectedCallout` offers Set Up / Back Home.
  With an Apple Watch source the one Start reads `Starting` (or `Resuming`) while the controller waits
  up to 10 s for Watch heart rate.
- **Busy actions** (`ActionButton busy`): the button keeps full strength (no 0.45 dimming), blocks
  presses, reports `busy` to VoiceOver, and shows `BusyDots` after the label: three 4 pt dots in the
  label color that light up one after another, none, one, two, three, in a 1.2 s cycle. The dots are hidden from VoiceOver and stay lit and still
  under Reduce Motion. Use it for any wait the rider started (ride start, Profile sync).
- **Storage notice** (`RideStorageNotice`): the ride's persistence state, directly under the timer
  header, from the pure `deriveStorageNotice`. Two amber warnings while riding (`Not saving to this
  device` when nothing durable exists, `Some ride detail was dropped` when seconds were lost) and one
  `noir.danger`-tinted callout when a finished ride failed to save (`Ride not saved`, with
  `Retry Save` + `Discard Ride`). While that callout is up it replaces the bottom control bar: those
  two buttons are the only way out of the state. A `Discard Ride` whose row delete fails still drops
  the ride and returns Home, but raises an `Alert` saying the ride will be offered again if the app
  reopens within a day, or will otherwise show up in ride history, so the leftover is never a surprise.
- **Live metric window** uses the latest 60 active seconds of the session's per-metric trend
  (`recentTrends`) through `useLatestReadings`. A second with no reading is a gap (`null`), never 0:
  power from `hasBikePower`, cadence from `hasBikeCadence`, speed from `hasBikeSpeed`, heart rate from
  the resolved reading. The trend's latest second is also the reading every slot shows, so a missing
  one reads `--`, never a fabricated `0`.
- The phase → label/controls/callout mapping is a pure, unit-tested view-model
  (`deriveTrainingView`, mirroring `homeViewModel`).

## Training summary

The ride-finished screen (`src/features/training/screens/TrainingSummaryScreen.tsx`, mockup
`design-mockups/app/screen-restyle-summary-A-recap.html`) follows the Training glass language,
**Direction A "Recap"**. Pushed screen: `headerShown: false`, its own `SafeAreaView` over
`noir.bg`, the glass `Summary` header, and a **pinned opaque bottom bar** (no hairline) hosting
`Discard` (danger) + `Save`/`Done` (primary). `Discard` is disabled while this screen sends the ride;
when an upload started before the screen was reopened still runs, a confirmed `Discard` keeps the ride
and shows `Upload In Progress`. When deleting the ride fails, the screen stays open and shows
`Couldn’t Delete Ride`, the alert History shows for the same failure. The screen surfaces the
per-second samples the DB already stores rather than only the final instantaneous reading.

- **Headline** (`MetricHeadline`, shared with the live chart) - no card: chart-ink
  `Ride complete` label row with the date caption, then the **distance** at 64 pt + `km`.
- **Readings panel** (`SecondaryMetricsGrid`) - `Time` (`HH:MM:SS`, as the Training timer) and
  `Energy` (kcal) in one hairline-divided panel.
- **Power through the ride** (`MetricPlot`, the plot of the live chart) - the whole ride's power
  in at most 60 equal slices of ride time (by each sample's elapsed second, so unstored seconds
  and seconds the bike sent no power for stay a gap; a measured 0 W stays on the baseline),
  `chartInk` line and fill, a dashed reference line at the ride's
  average, `Start` / moving-time axis labels, `Avg N W` caption. Shown only when at least one
  second has a power reading; a ride the bike never measured power for reads `--`, with no chart.
  Avg and Max power leave unmeasured seconds out.
- **Your effort** - one 2×2 `SecondaryMetricsGrid`: `Avg power`, `Avg heart rate`, `Avg speed`,
  `Avg cadence`, each with a quiet `Max …` detail line in `ink3`. No mint, no filled icons.
- **Share this ride** (`ShareRows`) - one panel with a row per provider: the provider glyph
  (FontAwesome5 `strava`, Ionicons `heart-outline`; `mintSoft` once uploaded, `chartInk`
  otherwise, never brand colours), name, a status line and a compact outline action. The pure
  `deriveShareRow` maps the upload state: `Not uploaded yet` + `Upload`, `Uploading…` (disabled while
  this screen uploads; a stored `uploading` row keeps a `Check` action so it can be refreshed),
  `Uploaded` (no action), `Upload failed` + `Retry`, `Upload interrupted` + `Check`, and
  `Not available right now` with a disabled `Upload` while Strava is switched off. Action labels
  name the provider for screen readers (`Retry Strava`, `Check Apple Health`). The longer notices
  stay as captions under the panel, followed by the `Recorded on …` gear caption. A provider's
  notice is hidden while this screen uploads to it, so it never contradicts `Uploading…`.
- **Upload alerts**: every send, `Upload Again` included, reports its outcome the same way:
  `Upload Complete` (`Saved to Apple Health` for Apple Health) with any warning appended (the bike
  was not set, or the app could not store the result), `Upload Failed` with a reason the rider can
  use (the provider's own, an expired connection, no internet, a rate limit; also when the app could not
  store the failure), else with `This ride could not be uploaded to <Provider>.`,
  `Already Uploaded` when the ride was already settled as uploaded and nothing was sent, or
  `Upload In Progress` when an earlier send is still running. A storage error behind a button that
  sends nothing gets its own title: `Upload Not Updated` for `Already There`, `Upload Not Checked`
  for `Check`. A warning names only the problem, since the sentence before it already says the ride was
  uploaded. No alert or caption shows the text of a caught Strava or storage error, an id or a module
  name: those go to the log.
- **Interrupted upload**: an attempt the app lost track of (process killed mid-upload, or a ride the
  provider accepted but the app could not store as uploaded) reads
  `Check <Provider>` over the caption `<Provider> upload was interrupted. Check <Provider> before
  uploading this ride again.` Tapping it opens the `Upload Interrupted` prompt with `Not Now`,
  `Already There` (records the ride as uploaded locally) and `Upload Again` (resends, accepting a
  possible duplicate). The app never chooses for the user: it cannot know whether the provider
  already has the ride. An `Upload Again` that fails keeps the `Check <Provider>` state, so the
  warning is never traded for a plain `Retry`. `Already There` that arrives too late (the attempt
  moved on) reports `Upload Not Updated`. If an `Upload Again` fails with a reason, that reason is stored on
  the row and appended to the caption on the next visit (`... was interrupted. The retry failed:
  <reason>. Check <Provider> before uploading this ride again.`), so the reason is not lost after
  the transient `Upload Failed` alert closes; the interruption framing stays in place because only
  the retry's own failure is a known fact, not the provider's outcome.
- Averages/peaks/trend/gear are a pure, unit-tested view-model (`deriveSummaryView`); the chart's
  reference line uses the same mean as `Avg power`. The
  final-snapshot fallback applies **only when no samples were persisted**; with samples present the
  screen trusts them (so a ride with no HR source reads `--`, not a stale final reading).

## User Profile

The body-metrics screen (`src/features/settings/screens/UserProfileScreen.tsx`, mockup
`design-mockups/app/screen-08-user-profile-A-athlete.html`) is Calm Noir, **Direction A —
"Athlete card"**. Pushed screen: `headerShown: false`, own `SafeAreaView` over `noir.bg`, in-screen
back chevron + `User Profile` title. **No user accounts** — never a name or avatar; this is body
data, not a profile identity.

- **Athlete hero** (`AthleteHeroCard`) — a `noir.card` "Body Profile" stat card: a 2×2 grid of
  Sex · Age · Weight · Height (Age derived from DOB) plus a **calorie-accuracy badge** with a
  one-line caption. Pure, unit-tested view-model `deriveProfileView` (reuses `deriveAgeYears` /
  `toKeytelInputs` / `toMifflinInputs`): all four fields → **Best** (mint); Keytel-complete but no
  height → **Good** (amber); otherwise → **Set up** (gray). The hero never renders a provider name.
- **Sync from a provider** — `Sync from Apple Health` / `Sync from Strava`
  (`ActionButton`), disabled until that provider is connected; success/error status
  line beneath.
- **Personal fields** — Sex (segmented Male/Female), Date of Birth, Weight (kg), Height (cm); each
  row keeps its **source badge** (`Apple Health` / `Strava` / `Manual`) and a per-field Clear action.
  A new entry must be a past date, 20-400 kg or 50-260 cm, with a comma or a dot; otherwise the field
  shows the expected range and keeps the saved value. An unchanged field is never checked.
  The blur-preserve editing rules and the explicit-sync-wins-per-field contract are unchanged.
- **How this is used** + **Clear All Fields** (danger) explain the Keytel / Mifflin–St Jeor usage.

## Link Provider Bike

Provider-gear linking (`src/features/integrations/screens/ProviderGearLinkScreen.tsx`, mockup
`design-mockups/app/screen-09-provider-gear-link-D-garage.html`) is Calm Noir, **Direction D —
"Garage browser"**. Pushed screen: `headerShown: false`, own `SafeAreaView` over `noir.bg`,
in-screen back chevron + `Link Provider Bike` title, and a **pinned bottom action bar**.

- **Garage header** — a provider chip showing **provider identity only** (e.g. `Strava`, mint
  accent — never brand orange; **no `Connected`/status claim** unless backed by a verified
  connection state) + a `Linking to · {bike}` context line, then the **Your Omni Bike** card with
  the current link status (none / linked / stale).
- **Available Provider Bikes** (`AvailableProviderBikeList` → `ProviderBikeRow`) — **tap-to-select**
  rows (`BikeGlyph` + name + meta); the selected row carries the 4px indigo accent-bar treatment
  (mirroring the Settings gear-selection pattern), and a mint **Possible match** pill marks computed
  matches. Meta strings come from the pure `providerBikeMetaLabel` view-model.
- **States**: bike-required, reconnect-required, loading, no-provider-gear, and error each render as a
  noir card; an outlined **Open Strava Gear** action also covers the no-gear path.
- **Refresh and errors**: the bike list loads again when this screen or Settings gets focus and when
  the app returns to the foreground there. A refresh of a list already on screen is silent and keeps
  the rider's pick; when it fails, the bikes stay and the error card appears below them, so no row moves
  under the rider's finger. The error is plain copy, the same in Settings (`Could not load your latest
  bikes. Open this screen again to retry.`), never the service's own message. When Strava does not
  open, an `Open Failed` alert says so; that is not a load error and changes no card. Lost permission
  is the exception: the reconnect-required card replaces the list and stays until a list loads.
- **Actions** — `Link Bike` (disabled until a bike is selected), `Skip for Now`, and `Unlink`
  (danger, shown only when a link exists). The reconnect-required card replaces the action bar and
  carries `Unlink` itself.

## Watch companion (Calm Noir)

The Apple Watch app (`ios/OmniBikeWatch Watch App/ContentView.swift`, mockups in
`design-mockups/watch/`) is Calm Noir, **Direction 02 "Big Number"**. It mirrors the phone's
ride flow on the wrist without duplicating it: the Watch surfaces **live HR**, **elapsed time**,
an **honest status**, and **on-wrist controls** — the bike metrics (Power/Speed/Cadence/Distance)
stay on the phone. The screen uses **OLED black** (`#000`) rather than `noir.bg` so the Always-On
state is cheaper to drive; all accents are the canonical tokens (mint `#10b5a4` / mintSoft
`#4fd8c8`, amber `#f5a524`, danger `#ef4b5c`, ink `#eef1f6` / ink3 `#828b9c`).

- **Active** — a status pill (the `DeviceStatus` vocabulary: **Ready / Connecting… / No signal /
  Paused**, same tones as the phone `StatusPill`), the **HR numeral hero** (mintSoft, `--` before
  the first sample), the **elapsed** `mm:ss` (from the workout builder, excludes paused time), and
  phase-driven controls: **Pause + End** (active) → **Resume + End** (paused). Pause is amber-tinted,
  Resume is mint-filled, End is danger-tinted.
- **Idle** — a calm "Waiting for ride · Start on iPhone" prompt (Start stays on the phone,
  where the BLE bike connects).
- **Always-On** (`isLuminanceReduced`) — status + HR + elapsed only, no buttons, dimmed.
- **Status derivation** — `Connecting…` (active, no sample yet) → `Ready` (fresh HR) → `No signal`
  (HR stalled > 8 s) → `Paused` (session paused).

**Controls are "watch-as-remote"** (the iPhone owns the ride): tapping Pause/Resume/End sends a
`watchControl` request to the iPhone, which runs the **same** `useTrainingSession` action a phone tap
would — so the engine, the bike FTMS state, persistence, navigation, and the Watch's own
`HKWorkoutSession` all stay in lockstep. See
[`watch-iphone-communication.md`](docs/apple-watch/watch-iphone-communication.md).

## Onboarding

First-launch flow (`src/features/onboarding/`), Calm Noir, two steps inside `OnboardingScreen` with a
250 ms fade (skipped under reduced motion): **Welcome**, then the **"Set up your ride"** checklist.
`Continue` marks onboarding complete and replaces to Home; nothing is mandatory, only the Smart
Bike is needed to ride. Setup pushes (bike, profile, Heart rate) are allowed during onboarding.

- **Welcome** (`OnboardingWelcome`) shows the Omni Bike wordmark, `Ride indoors. See every watt.`,
  bike readings and optional heart-rate sources. Only Watch-capable platforms mention Apple Watch.
  The sample power chart opens the demo. `Get started` advances to the checklist.
- **Checklist** (`OnboardingChecklist`) - back chevron to Welcome, kicker `n of N ready`, title
  `Set up your ride`, then sections: **Ride** (Smart Bike, Heart rate) and **Calories & history**
  (Apple Health, Body profile). Apple Health is iOS-only (`isAppleHealthSupported`), so Android shows
  Body profile alone. `n of N ready` counts rows that are **set up**, not rows that are live.
- **Row anatomy** (`OnboardingRow`) - `noirSurface.panel` card: icon box (`BikeGlyph` or Ionicons
  in `indigoSoft`), name + kind subtitle, trailing pill. Accessibility label is `name: pill label`.
  Pure view-model `deriveOnboardingRow`; live inputs from `useOnboardingRows`.
- **Status source per row**
  - Smart Bike: saved bike name (else `Smart Bike`), `StatusPill` from `bleDeviceStatus`
    (saved, connected, reconnect state). Ready once a bike is saved.
  - Heart rate: effective primary source. Strap: its saved name + `bleDeviceStatus`. Apple Watch:
    `watchIdleReadiness`. Otherwise `Heart rate` / `Not set up`. Ready when the effective source is a saved strap or an Apple Watch that is not `Unavailable`.
  - Apple Health: `TonePill` `Connected` (good) / `Not connected` (inactive). Ready when
    connected; the row is then disabled (also while connecting). Press runs the connect flow, failure shows an alert.
  - Body profile: `TonePill` from `deriveProfileView().accuracy` (`Best` / `Good` / `Set up`).
    Ready for anything but `Set up` (inactive).
- **iOS `Unavailable` Watch rule** - an Apple Watch selected as the HR source but resolving to
  `unavailable` (no companion app or Watch) does **not** count as set up: the row falls back to
  `Heart rate` / `Not set up`, kind `Apple Watch or Bluetooth sensor`.
- **`TonePill`** (`src/ui/components/TonePill.tsx`) - noir dot + label pill keyed by
  `DeviceStatusTone` via `noirPillTones`; the noir `StatusPill` is built on it. Used for the Health and
  profile rows. Wrap it in a `pillSlot` in centered rows (it self-aligns to the top).
- **Row routing** - Smart Bike: `/onboarding-gear-setup?target=bike`. Heart rate: `/onboarding-hr`
  on iOS (Watch capable), `/onboarding-gear-setup?target=hr` elsewhere. Body profile:
  `/onboarding-profile`.
- **Heart rate screen** (`OnboardingHrScreen`, iOS) - `Heart rate` glass header, one-line hint, a
  `GearCard` for Apple Watch (with `WATCH_HR_UNAVAILABLE_HINT` when `unavailable`) and a strap
  `GearCard` once saved, else a secondary `Add Bluetooth HR` button. Tapping a card selects it as
  primary. A strap saved while the screen was away (pairing pushes over it) becomes primary on
  return; one already saved at mount is left alone. `Done` goes back.

## Illustration Style

Flat illustration with soft gradients in the brand palette. No photorealism. No text inside illustrations. Square aspect for hero illustrations. Consistent line weight and color treatment across all screens — illustrations in the same flow MUST share style.

The sample ride card displays simulated readings in the same chart style as Training.

## Screen headers

Every screen sets `headerShown: false` and draws its own header over `noir.bg`: the tab screens
(**Home**, **History**, **Settings**) an in-content title, a pushed screen (**Training**, **Summary**,
**User Profile**, **Link Provider Bike**) a `GlassScreenHeader` with the back control. The root layout's
loading and error fallbacks use `AppScreen`.

## Platform-conditional surfaces (iOS-only features)

Some integrations have no Android equivalent and are **hidden on Android** rather than shown as
dead UI — the app degrades to its core ride experience (BLE bike + BLE HR strap + training + history
+ Strava). Gating is centralized in two predicates, not scattered `Platform.OS` checks:

- **`isAppleWatchAvailable(Platform.OS)`** — Apple Watch as an HR source and the on-wrist
  Pause/Resume/End remote. On Android the HR-source picker simply omits the "watch" tile
  (`availableHrSources` only offers it when supported); BLE strap is the only HR source.
- **`isAppleHealthSupported(Platform.OS)`** — Apple Health (HealthKit) workout sync. On Android the
  app hides: the Settings **Apple Health** integration row, the User-Profile **Sync from Apple
  Health** button (and its empty-state copy), the Training-Summary **Save to Apple Health** button
  (and its failed caption), and the **Apple Health** glyph in History rows. The Apple Health export
  provider is also not registered.

Strava and all BLE surfaces are cross-platform and always shown. Dark mode is enforced on Android via
`expo-system-ui` (so `userInterfaceStyle: 'dark'` themes native surfaces — alerts, pickers — to match
Calm Noir).
