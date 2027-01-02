# Cal Watch

Cal Watch is a monthly calendar for Even G2. It shows a full month grid —
not just today's events — on the Even dashboard widget, in the widget's
expanded view, and as a plugin, with a phone settings screen in the Even app.

Cal Watch は Even G2 向けの月間カレンダーです。今日の予定だけでなく
1か月分のカレンダーグリッドそのものを、ダッシュボードウィジェット、
タップ時全画面、プラグインに表示します。設定は Even アプリ内の
スマホ側画面とグラス側メニューの両方から変更できます。

- Display name: `Cal Watch`
- Package ID: `com.syamcs.calwatch`
- Current version: `0.6.42` (Beta)
- No account or calendar-service sign-in is required. The app only shows
  the calendar itself; it does not read your schedule.
- Requires Even Realities App 2.5.0 or later (for the dashboard widget).
- Privacy: the widget fetches calendar data from the developer's backend
  (`calwatch-backend.syamcspublic.workers.dev`), sending only display
  settings (language, week start, time zone name) as query parameters.
  No schedule or personal data is collected. On first install the widget
  uses Asia/Tokyo until you open the app once.
  プライバシー：ウィジェットは開発者のバックエンド
  （`calwatch-backend.syamcspublic.workers.dev`）からカレンダーデータを
  取得し、表示設定（言語・週開始・タイムゾーン名）だけをクエリで
  送ります。予定や個人情報は収集しません。初回インストール直後は
  アプリを一度開くまでウィジェットはAsia/Tokyo既定で表示されます。
- 0.6.42: listing text only. The store description no longer
  mentions the test-view flag among the display settings sent to
  the backend; display, settings, and what is sent are unchanged,
  and the test logic stays in code. No Worker deploy is needed.
- 0.6.41: test view entries commented out. The two-digit
  marker was confirmed on device in 0.6.40, so both the
  glasses-menu Test item and the phone-screen Test View toggle
  are removed from display (commented out; uncomment to
  re-enable). The test logic itself stays: the pretend-today
  rendering, the `test=1` widget declaration, and the backend
  handling are unchanged, so no Worker deploy is needed. Menu
  order is back to Scroll Lock, Week Starts On, Language, and
  the listing text no longer mentions the test view.
- 0.6.40: plugin marker vertical centering and widget test view.
  On device the plugin two-digit today marker had a narrower top
  margin than bottom (measured for the 22nd: digit ink y145-159
  inside frame y142-165, about 1px top / 4px bottom); the plugin
  day-digit baseline moves 20 to 21.5px so both margins are about
  2.5px. The widget was re-measured and is already balanced
  (about 3px each), so its rendering is unchanged. The test view
  now covers the widget too: the glasses-menu Test item and a new
  phone-screen Test View toggle are linked, and while on, the
  widget request declares `test=1` through the manifest config
  route (`calwatch.widget.test` mirror key), so only that request
  gets 22 Jan 2027 from the backend (month, date line, and tiles;
  clock keeps the real time). No declaration, `test=0`, invalid
  values, and `api` undeclared / `api=2` responses are unchanged.
  The state is not saved in settings; the mirror is rewritten to
  `0` on startup, so reopening the app returns to the real today
  (the widget may take up to 60 seconds to follow either way).
  Backend: Worker deploy is required for the test declaration;
  normal and legacy responses do not change.
- 0.6.39: plugin test view. A Test item at the end of the
  glasses menu (after Scroll Lock, Week Starts On, Language)
  switches the plugin to pretend today is Friday 22 Jan 2027, so
  the two-digit today marker can be checked on the real glasses
  (month line, weekday header, weekend dimming, and the marker
  all follow 22 Jan; the clock keeps the real time). The item
  then reads Back to today, the state is not saved, and closing
  the app returns to the real today. The widget card, expanded
  view, and backend responses (`api` undeclared, `api=2`,
  `api=3`) are unchanged, so no Worker deploy is needed.
- 0.6.38: widget today-marker widening. On the 200x200 widget
  image the rounded-rectangle box around a two-digit today left
  only about 0.8-1.8px between the digit ink and the frame
  (measured; no overlap, but cramped in the app preview). The
  widget marker half-width goes 13 to 13.5px (about 0.5px more
  clearance each side, still inside the cell, no interference
  with neighbouring digits or rows), and the widget day-digit
  baseline moves down 1px so the digit ink center matches the
  cell/marker center (it sat about 1.5px high). Plugin marker,
  digit size, month/weekday lines, weekend dimming, and menu
  order are unchanged. Backend: only `api=3` tiles change;
  undeclared (published 0.6.29) and `api=2` responses are
  unchanged. Preview sample regenerated.
- 0.6.37: date-line centering fix. Costing every digit at 11.5px
  (0.6.18, to keep the start position fixed) overestimated lines
  full of narrow `1` glyphs (actual width about 8px) and shifted
  the center left — about 7px for `2027/1/2(土)11:51` in the
  expanded view, more with seconds in the plugin. The date part is
  now costed at actual width and the time part at its per-digit
  average width, so the start position still never moves as the
  clock ticks, but the mean center offset over a day is within
  about 2px on the expanded view and the plugin, both languages.
  Backend: only `api=3` gets the recentered pad; undeclared
  (published 0.6.29) and `api=2` responses are unchanged.
- 0.6.36: widget preview sample updated. The manifest
  `defaultData` now carries the fixed Dec 2026 rich calendar
  (month text plus the `rich0`–`rich3` image tiles, today boxed
  on the 28th, dimmed weekends), generated by
  `scripts/generate-widget-preview.mjs` through the same backend
  rendering path as the live `api=3` response, so the Even app
  preview shows the current calendar on the card and the expanded
  view instead of the month line alone. Backend responses are
  unchanged: undeclared (published 0.6.29), `api=2`, and `api=3`
  expressions are byte-for-byte the same as 0.6.35.
- 0.6.35: widget weekday header fix. At 13px the Light atlas thin
  horizontal strokes (the T bar in Tue/Thu, the F bar and i stem in
  Fri) fell between bilinear sample points and looked clipped or
  weekend-dimmed on device. The widget weekday row (src and backend)
  now uses area-average sampling; the plugin and day digits keep the
  previous bilinear rendering. Pixel tests pin both languages and
  all three week starts: weekend columns cap at intensity 100,
  weekday columns stay clearly brighter, and the English top-stroke
  band carries real ink. Backend `api=3` expression shape is
  unchanged; undeclared (published 0.6.29) and `api=2` responses are
  byte-for-byte unchanged.
- 0.6.34: rich calendar unified — the toggle is gone (phone screen
  and glasses menu; old saved values are ignored) and the plugin,
  widget card, and expanded view always draw the calendar as an
  image. On the dashboard the month line is plain text above the
  image (card `header`, expanded `ecol3` first line, language
  conformant: `Apr 2027` / Wareki), so the 200×200px widget image
  spends its full height on the weekday row and six week rows
  (row height 25→27px, weekday-to-first-row gap widened) and moves
  below the month text (card y=60, expanded y=74). The widget
  image also switches from the Regular to the Light atlas, matching
  the plugin since 0.6.33. Glasses menu order is now Scroll Lock,
  Week Starts On, Language; phone sections below the preview are
  Controls, Display, Language. Backend: `api=3` always returns the
  new expression (month text + tiles) regardless of the legacy
  `rich` parameter; undeclared (published 0.6.29) and `api=2`
  responses are byte-for-byte unchanged. Listing text updated;
  not published yet.
- 0.6.33: device-feedback fixes. Rich off still showed the image
  area covering the plain text (empty values in 0.6.31, transparent
  tiles in 0.6.32 — the official docs treat transparency as black,
  and the black pixels overwrote the text), so rich off now omits
  the image fields entirely, which the docs say clears the previous
  image; `defaultData` likewise carries no image fields, and the
  layout zOrder groups swapped (text 0–7, images 8–11) as a hedge.
  The plugin rich calendar alone gets smaller, thinner digits
  (Noto Sans Light atlas; day 24→20px, month 26→22px, weekday
  20→17px) while the widget card/expanded keep Regular as-is.
- 0.6.32: device-feedback fixes. Rich off now returns transparent
  PNG tiles instead of empty image values (empty values left an
  opaque cover over the middle text columns on device), and the
  manifest `defaultData` is the plain sample with transparent tiles
  instead of the rich sample. Today is boxed in a rounded rectangle
  instead of a wide ellipse, weekends dim to intensity 100/255
  (150 looked the same brightness on device), widget day digits grow
  19→20px inside the same 200×200px canvas (the 4×100×100px image
  limit caps the canvas there), and the Rich Calendar toggle moved
  above Header Position on the phone screen.
- 0.6.31: rich calendar now also covers the widget card and expanded
  view (backend-generated 200×200px image, same toggle, default off),
  with the device-feedback design fixes: no rules, a thinner font
  (Noto Sans Regular instead of SemiBold), and today's ellipse
  outline kept inside its cell. The Language setting moved from the
  top of the phone screen to directly below the calendar preview.
  The backend contract is now `api=3`; `api=2` (0.6.30) and
  undeclared (published 0.6.29) requests keep their exact previous
  responses.
- 0.6.30: replaced Date Format with a top-level Language setting
  (English / Japanese). English shows `Sat, 3 Apr 2027 07:03:08` and
  `Apr 2027`; Japanese keeps the previous Wareki expression. Old saved
  Date Format values migrate (Wareki → Japanese, others → English).
  Added an optional rich calendar prototype (default off) that draws the
  plugin calendar as an image. `app.json`
  now carries `tagline` / `description` listing text, and `npm test`
  runs the regression tests.
- 0.6.29: declared `min_app_version: 2.5.0`, bilingual network permission
  description, widget manifest interval compatibility field, and earlier
  first draw on glasses (default settings first, then saved settings) with
  startup retry, so the glasses never stay blank while settings load.

![Cal Watch dashboard widget showing the December 2026 month grid, with today (the 28th) in brackets](docs/images/widget-preview.svg)

*The dashboard widget card: a full month grid with today in brackets.
ダッシュボードウィジェットカード：1か月分のグリッドと、括弧で示す今日の日付。*

## What you see / 表示内容

The calendar grid is drawn as an image (today boxed in a rounded
rectangle, dimmed weekends) on the plugin and the widget; header lines
and the dashboard month line are plain text in the fixed system font.
There is no holiday display.

| Surface | Size | Header | Notes |
|---|---|---|---|
| Dashboard widget card | 352×288 | Month line only, e.g. `Dec 2026` | Always the current month in the selected time zone. Refreshed every 60 seconds. |
| Widget expanded view | 576×288 | Date line with time (to the minute) + month line | Opened by tapping the widget. Seconds cannot be shown because widget data refreshes at most every 60 seconds. |
| Plugin | 576×288 | Date line with seconds + month line | Generated locally in the plugin; the clock updates every second and "today" follows midnight. You can browse other months. |
| Phone settings screen | Even app WebView | Current-month preview | Settings changes are reflected in the preview immediately. |

The header lines look like this (Saturday, 3 April 2027, English). The
month grid under them is the one in the image above.

- Date line (plugin, with seconds): `Sat, 3 Apr 2027 07:03:08`
- Date line (expanded view, to the minute): `Sat, 3 Apr 2027 07:03`
- Month line: `Apr 2027`
- Japanese: `2027/4/3(土)7:03:08` and `令和9年4月`

The dashboard card shows only the month line above the grid; the expanded
view and the plugin show both lines.

## Controls / 操作

| Gesture | Action |
|---|---|
| Swipe up | Previous month. In header-only view, move the header to the previous position. |
| Swipe down | Next month. In header-only view, move the header to the next position. |
| Tap | If another month is shown, return to this month. If this month is shown, toggle between the calendar and the header-only view. |
| Tap + long press | Open the glasses menu (Scroll Lock, Week Starts On, Language). Menu items show the value you will switch to, not the current value, in the current display language. (The Test item added in 0.6.39 and the phone-screen Test View toggle are commented out since 0.6.41; the test logic remains in code.) |
| Long press | Return to this month (auxiliary; a long press right after a tap may be taken by the OS menu). |
| Double tap | Exit confirmation dialog. |

The browsed month is not saved, and browsing in the plugin does not change
the dashboard widget, which always shows the current month.

### Header-only view

Tapping while this month is shown switches to a header-only view that shows
just the date line with seconds. Scrolling cycles its position through
top center → top right → center → bottom left → bottom center → bottom
right → top left. The chosen position is saved and restored next time, and
can also be set from the phone screen (Header Position).

## Settings / 設定

Settings are shared between the phone screen and the glasses menu: changing
one side updates the other immediately. The one exception is Time Zone,
which can only be changed on the phone screen. Settings are stored in SDK
local storage (`calwatch.settings.v1`), so they survive app restarts. The
header position keeps its own long-standing key
(`calwatch.headerPositionIndex`). On the phone screen the sections below
the calendar preview are Controls, Display, then Language (0.6.34 order;
this supersedes the 0.6.31 placement of Language directly below the
preview). The glasses menu order is Scroll Lock, Week Starts On,
Language (the Test item from 0.6.39 and the phone-screen
Test View toggle are commented out since 0.6.41; the
pretend-today test logic remains in code, not saved).

| Setting | Values | Applies to |
|---|---|---|
| Scroll Lock (Controls) | On / Off | While on, scrolling on the glasses changes neither the month nor the header position |
| Header Position (Display) | 7 positions (see above) | Plugin header-only view |
| Week Starts On (Display) | Sunday / Monday / Saturday | Phone preview, plugin, widget card, expanded view |
| Time Zone (Display) | Auto (System) / Tokyo / Singapore / London / Paris-Berlin / New York / Chicago / Los Angeles / Honolulu / Sydney / UTC | Phone preview, plugin, widget card, expanded view. Phone screen only; not in the glasses menu |
| Language | English / Japanese | Weekday, month name, month line, date line, and glasses menu wording everywhere; see below |

### Language in detail

Language drives the weekday labels, month
names, the month line (the second line in the plugin and expanded view,
the only header line on the widget card), the date line, and the glasses
menu wording on every surface. Fixed headings on the phone screen stay
bilingual (English first, Japanese second) so the setting itself can
always be found; the preview and the glasses follow the chosen language.

| Language | Date line example | Month line example | Weekdays |
|---|---|---|---|
| English | `Sat, 3 Apr 2027 07:03:08` | `Apr 2027` | Sun–Sat |
| Japanese | `2027/4/3(土)7:03:08` | `令和9年4月` | 日–土 |

Japanese keeps the previous Wareki expression exactly. Settings saved by
older versions migrate once: Wareki becomes Japanese, `YYYY/MM/DD` and
`M/D/YYYY` become English, and the old value is not written back.

The era is not hard-coded. It comes from the runtime's Japanese calendar
data (`Intl.DateTimeFormat` with `ja-JP-u-ca-japanese`), so browsing to a
past month shows that month's era — for example April 2019 is `平成31年4月`
and May 2019 is `令和元年5月` — and a future era change is followed once
the runtime's calendar data is updated. The month line is judged by the
15th of the month, so a month in which the era changes mid-month is shown
with the era in effect on the 15th. A small era table is kept as a fallback
for runtimes without Japanese calendar support.

### Rich calendar

Since 0.6.34 the calendar body is always drawn as an image — there is
no toggle (the phone switch and glasses menu item from the 0.6.30
prototype are gone, and old saved `richCalendar` values are ignored).
Today is boxed by a rounded-rectangle outline inside its cell, weekend
columns are dimmed, and there are no rules. It covers the plugin and
the widget card and expanded view. Header clocks stay plain text (per
second in the plugin, to the minute in the expanded view), the
header-only view stays plain text so its position cycle is unchanged,
and the phone preview always follows the same design (dimmed
weekends, boxed today).

On the dashboard the month line is plain text above the image (card
`header` at y=32, expanded `ecol3` first line at y=46; English
`Apr 2027`, Japanese Wareki), so the widget image no longer spends
its top strip on the month: the full 200px height goes to the
weekday row and six week rows (weekday baseline 22, first row top
35, row height 27px, up from 39/48/25px when the month was inside),
and the canvas sits below the month text (card y=60, expanded y=74,
bottoms at 260/274 of 288). The plugin keeps its month line inside
the image, under the per-second clock text.

Measured limits behind the design (pinned in `tests/calwatch.test.mjs`):

- Plugin: the grid area is 322×224px. Plugin image containers allow at
  most 288×144px and 4 per view, so the canvas is split into four
  161×112px tiles (2×2) plus header and input-capture text containers:
  6 containers total, versus 8 text containers in the header-only
  view. Each tile is an 18,212-byte grayscale PNG (stored DEFLATE, no
  compression), 72,848 bytes for all four, regenerated and sent only
  when the month, settings, or date change, never per second. If the
  glasses reject the image page, the plugin falls back to plain text
  as a safety net and retries the image on the next rebuild.
- Widget: image containers are at most 100×100px × 4 per view, reaching
  only 200×200px — short of the 322×224px grid — so the widget draws a
  dedicated 200×200px canvas (column pitch about 28.6px; day digits at
  20px). 200×200px is the ceiling: four 100×100px containers in a 2×2
  arrangement bound any canvas to at most 200px per side and
  40,000px² in area, and card/expanded share the same tiles through
  one binding, so the expanded view cannot grow separately. The card
  places the canvas at x=76, y=60 (below the month text), the
  expanded view at x=188, y=74. The layout declares 8 text containers
  (month text plus the retained plain columns, kept so the plain
  expression can be restored quickly) plus 4 image containers
  (`rich0`–`rich3`, 12 total) in each view; card and expanded share
  the same container names and binding, so the response carries one
  set of four tiles. The backend generates the tiles (base64 PNG),
  keeps the month and date lines as text, and empties the calendar
  columns. Generation happens on the widget's 60-second fetch, never
  per second. Measured response sizes (Dec 2026): 54,669 bytes
  English and 54,676 bytes Japanese (four 10,168-byte tiles, 54,240
  base64 characters), far below the 256KB widget limit; the legacy
  plain responses stay about 1.1KB. `defaultData` in the manifest
  is the app preview sample (0.6.36): the fixed Dec 2026 rich
  calendar with the same tiles the backend generates, so the
  preview matches the live display; live data replaces it on the
  first fetch. Regenerate it with
  `node scripts/generate-widget-preview.mjs` after rendering
  changes (a test pins it to the backend generation path).
- Glyphs come from a pre-rendered atlas generated from OFL fonts,
  following the Next Ride atlas method (that atlas itself only carries
  digits and a few letters, so it could not render weekday/month
  names or Japanese kanji). SemiBold (0.6.30) looked too bold on
  device, so 0.6.31 used Regular; the plugin moved to a Light atlas
  with smaller digits in 0.6.33, and the widget followed to Light in
  0.6.34 to soften the boldness (CJK stays Regular;
  `src/rich-font-atlas-light-data.ts`, backend copy
  `backend/rich-font-atlas-light-data.mjs`). The Regular atlas files
  remain in the repo for revert. No font file ships and nothing is
  fetched at runtime; the atlas data is text (base64), so it travels
  through the normal source push. Tests pin backend and plugin-side
  widget rendering to identical PNG bytes.

### Time zone

By default (**Auto**), all times follow the phone's system time zone.
On the phone settings screen you can instead pick a representative city —
Tokyo, Singapore, London, Paris/Berlin, New York, Chicago, Los Angeles,
Honolulu, Sydney, or UTC — and use Cal Watch as a world clock, without
changing the phone's own time zone setting. The selection applies to the
phone preview (immediately), the plugin, the widget card, and the expanded
view. It can only be changed on the phone screen; the glasses menu does
not offer it.

The widget is generated by the backend, so the app passes the effective
IANA time zone name (for example `America/New_York`; in Auto, the phone's
system time zone) to it through the widget config mechanism described
below, and the backend computes "today" and the clock in that time zone.
The effective time zone is saved when the app is opened and whenever a
setting changes, so after travelling to another time zone in Auto, open
Cal Watch once for the widget to follow. Until the app has been opened at
least once after installing or updating, the widget falls back to
`Asia/Tokyo`.

### Widget refresh delay

The phone preview and the plugin react immediately, but the dashboard
widget is refreshed by the Even app at most every 60 seconds, so a setting
change can take up to about 60 seconds to appear on the widget. The same
note is shown at the bottom of the phone settings screen.

## How it works / 仕組み

```text
CalWatch/
├── app.json                  # Plugin manifest (min_sdk_version 0.0.16)
├── index.html                # Plugin entry point (also hosts the phone screen)
├── src/
│   ├── main.ts               # Plugin view: month grid, browsing, per-second clock, glasses menu
│   ├── phone-ui.ts           # Phone settings screen (Even app WebView)
│   ├── phone.css             # Phone screen styles
│   ├── settings.ts           # Shared settings, language expressions, Wareki era handling
│   ├── rich-calendar.ts      # Rich calendar: atlas rendering, plugin/widget PNG tiles
│   ├── rich-font-atlas-data.ts # Generated glyph atlas, Regular (kept for revert)
│   └── rich-font-atlas-light-data.ts # Generated glyph atlas, Light (plugin + widget)
├── public/widget/
│   ├── layout.json           # Widget layout (8 text + 4 rich image containers per view)
│   ├── manifest.json         # Widget data source, bindings, config, preview defaultData
│   └── icon.png              # Widget icon (24×24)
├── backend/
│   ├── worker.js             # Calendar generation API (Cloudflare Workers, production)
│   ├── rich-widget.mjs       # Widget rich image generation (backend)
│   ├── rich-font-atlas-data.mjs # Regular atlas copy (kept for revert)
│   ├── rich-font-atlas-light-data.mjs # Light atlas copy for the backend
│   └── server.cjs            # Same responses in Node, for local checks
├── scripts/
│   ├── make-listing-icon.mjs # Generates the Even Hub listing icon
│   ├── generate-widget-preview.mjs # Regenerates the manifest preview sample
│   └── generate-rich-font-atlas.py # Regenerates the rich glyph atlas
├── tests/
│   └── calwatch.test.mjs     # Regression tests (npm test)
├── licenses/                 # OFL texts for the rich atlas fonts
├── docs/images/
│   └── widget-preview.svg    # README illustration of the widget card
├── wrangler.toml             # Cloudflare Workers deployment settings
├── vite.config.ts
├── tsconfig.json
├── package.json
└── README.md
```

Which files produce which surface, and what a change requires:

| Surface | Source | To ship a change |
|---|---|---|
| Plugin + phone screen | `src/`, `index.html`, `app.json` | Build, pack, upload, promote |
| Widget layout / manifest / icon | `public/widget/` | Build (copies into `dist/`), pack, upload, promote |
| Widget data (card + expanded) | `backend/worker.js` | `npx wrangler deploy` |
| Listing icon | `scripts/make-listing-icon.mjs` | Generate, then `evenhub update --icon` (no version bump, pack, or upload) |

### Widget data flow

The Even app fetches widget data from a small Cloudflare Workers endpoint:

```text
GET https://calwatch-backend.syamcspublic.workers.dev/calendar
    ?api=3&appVersion=0.6.42&language=en|ja&weekStart=0|1|6
    &timeZone=America/New_York&test=0|1
```

- The response contains `header` / `col0`–`col6` for the card and
  `headerExpanded` / `ecol0`–`ecol6` for the expanded view. For
  `api=3` the calendar columns are empty, `header` and the `ecol3`
  first line carry the month line as text, and `rich0`–`rich3` carry
  the calendar image tiles (base64 PNG) shared by both views.
- `?year=2026&month=12` is also accepted for manual checks. Missing or
  invalid values fall back to the defaults (English, Sunday start,
  `Asia/Tokyo`). The `timeZone` value is validated with `Intl` before
  use. The `api=3` response is 54,669 bytes (English, Dec 2026), far
  below the 256KB widget limit.
- Version negotiation (0.6.30, `api=3` in 0.6.31): the widget declares
  `api`, the compatibility contract for the display logic, plus
  `appVersion` for diagnostics. The backend switches logic on `api`
  only, so a version bump that does not change the contract needs no
  backend branch. Requests without `api` (the published 0.6.29 widget,
  which sends the legacy `dateFormat=ymd|mdy|wareki`) keep the exact
  0.6.29 expressions and response fields, byte for byte. `api=2`
  (0.6.30) gets the language-based plain expressions and no image
  fields, even if a stray `rich=1` is mixed in. `api=3` always gets
  the rich expression (month text + image tiles) since 0.6.34,
  regardless of the legacy `rich` parameter, so a 0.6.33 Beta widget
  still declaring `rich=0` also moves to the new expression once the
  backend deploys; published users (undeclared / `api=2`) never see
  a change from a backend deploy. Unknown future `api` values clamp
  to the newest known contract.
- Settings reach the widget through the official config mechanism:
  `manifest.json` declares `config.source.localStorage` entries that the
  Even app passes as query parameters. The app mirrors the values into
  `calwatch.widget.api` / `calwatch.widget.appVersion` /
  `calwatch.widget.language` / `calwatch.widget.weekStart` /
  `calwatch.widget.timeZone` for this purpose (the legacy
  `calwatch.widget.richCalendar` mirror is still written as `1` so a
  not-yet-updated 0.6.33 widget does not stay in its off state, but
  the manifest no longer sends it). The config entries are not
  `required`, so the widget still loads with defaults before the app has
  ever been opened; until the updated app has been opened once and
  mirrored `api=3`, the widget keeps the previous expressions, which is
  the safe side of the negotiation.
- The endpoint handles no personal data. Do not bundle secrets or API keys
  into the `.ehpk` package.

`backend/server.cjs` returns the same responses locally
(`node backend/server.cjs`, port 3001) for checking generation logic
without deploying.

### Text layout on the glasses

The plain glasses text (headers and the dashboard month line) is a
fixed system font (size 20, line height 28px, top-left aligned);
custom fonts are not available for text. The calendar grid is the
image exception: the plugin covers its 322×224px grid with four
161×112px tiles, and the widget, whose image containers are max
100×100px and at most 4 per view, draws a dedicated 200×200px canvas
(see above). The plain column layout below is retained for the
legacy backend expressions (`api` undeclared / `api=2`), the plugin
header-only view, and quick revert.

- Each weekday column is its own text container: 7 columns plus the header
  use all 8 containers allowed per view. Column pitch is 46px
  (7 × 46 = 322px), centered with side margins, and each container is 56px
  wide so a bracketed two-digit today cell such as `[28]` never wraps.
- Because column positions are fixed by container coordinates, proportional
  glyph widths only matter inside a column. Leading spaces, calibrated
  against simulator and device measurements (a half-width space is about
  5px; digits average about 11.5px; weekday names range from about 19px for
  `Fri` to about 37px for `Mon`), center each value in its column.
- Header lines are centered with the same measured widths. For the
  per-second clock, digits are treated at one nominal width so the start
  position does not jump as seconds change (English also zero-pads the
  hour, so its padding is constant all day; Japanese keeps the unpadded
  hour). Month-name letters (`Jan`–`Dec`) and the comma use estimates
  following the measured table and still need device confirmation. The
  Wareki month line is wider (four kanji) and is centered with fewer
  leading spaces; Japanese weekday labels are centered likewise.
- A two-month view was tried and dropped: padding in ~5px steps makes
  column error accumulate to the right, so the app shows one month.

## Development / 開発

Prerequisites:

- Node.js 18 or later (developed with the v24 series)
- Even Hub CLI (`@evenrealities/evenhub-cli`), logged in
- Cloudflare account for Workers deployment (`npx wrangler login` done)
- Optional: `@evenrealities/evenhub-simulator` for plugin checks

Setup:

```powershell
cd CalWatch
npm ci
npm test
npx tsc --noEmit
```

### Release sequence

Bump the version in `app.json`, `package.json`, and both root entries of
`package-lock.json` first, then run the
steps that match what changed (see the surface table above). The full
sequence is:

```powershell
cd CalWatch
git pull
npm ci
npx tsc --noEmit
npm run build
npx wrangler deploy
evenhub pack app.json dist -o calwatch.ehpk --sdk-ver 0.0.16
evenhub upload calwatch.ehpk -m "Describe the change in English"
evenhub promote 0.6.42 --to beta --package-id com.syamcs.calwatch
```

Notes:

- Skip `npx wrangler deploy` when `backend/` did not change. A backend-only
  change needs just `git pull` and `npx wrangler deploy`.
- Do not pass `-c` to `evenhub pack`. That flag checks package ID
  availability for first registration; for this registered app it fails with
  "Package ID is already taken".
- After changing `public/widget/manifest.json`, run `npm run build` so the
  updated file is copied into `dist/` before packing.
- The top-level `config` and `defaultData.config` in `manifest.json` are
  required; removing them makes packing fail.
- After promoting, update from Beta tester in the Even app and check on a
  real device. Simulator font rendering differs slightly from the device,
  so alignment is only settled on hardware.

### Simulator (plugin only)

The simulator cannot preview the widget card or expanded view; check those
from the dashboard in the Even app.

```powershell
# Once
npm install -g @evenrealities/evenhub-simulator

# Window 1: dev server
cd CalWatch
npm run dev

# Window 2: simulator
evenhub-simulator http://localhost:5173
```

Arrow keys swipe; clicking exercises tap actions and saves a PNG of the
view (composite it on black to read it).

### Listing icon

The widget icon (`public/widget/icon.png`, black-and-white grayscale)
cannot be used as the Even Hub listing icon. Listing icons must be 24×24
PNGs where every pixel is either fully transparent or opaque `#F4F4F4`,
and visible pixels form complete 2×2 blocks; passing the widget icon is
rejected with `icon pixel (0, 0) is #000000; ...`.

The same artwork, adjusted to those rules (black → transparent,
white → `#F4F4F4`, the two top marks extended to 2×2, and the right mark
shifted 1px left so the icon is left-right symmetric), is generated by a
dependency-free Node script:

```powershell
node scripts/make-listing-icon.mjs
evenhub update --icon assets/icon-listing.png --package-id com.syamcs.calwatch
```

The icon is listing metadata only and is not inside the `.ehpk`, so updating
it needs no version bump, pack, upload, or promotion.

## Limitations / 制限事項

| Item | Limit |
|---|---|
| Widget refresh interval | Minimum 60 seconds (this app uses 60) |
| Text containers | At most 8 per view (widget views declare 8 text + 4 image; plugin calendar uses 2 text + 4 image) |
| Image containers | At most 4 per view; plugin max 288×144px each, widget max 100×100px each |
| Widget response | At most 256KB (this app: 54,669 bytes for `api=3`; legacy plain about 1.1KB) |
| Widget endpoint | HTTPS required for release packages |
| Font | Fixed system font, size 20, line height 28px for text; calendar image uses a pre-rendered Light glyph atlas |

Notifications are not implemented. The calendar shows dates only — no
events, holidays, or schedule data — and no personal information is
collected or sent anywhere.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE)
file for details. The rich calendar glyph atlas was rendered from OFL
fonts (Noto Sans Regular/Light, Noto Sans CJK JP Regular); their licence texts are in
`licenses/`.
