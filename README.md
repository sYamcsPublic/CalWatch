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
- Current version: `0.6.30` (Beta)
- No account or calendar-service sign-in is required. The app only shows
  the calendar itself; it does not read your schedule.
- Requires Even Realities App 2.5.0 or later (for the dashboard widget).
- Privacy: the widget fetches calendar text from the developer's backend
  (`calwatch-backend.syamcspublic.workers.dev`), sending only display
  settings (language, week start, time zone name) as query parameters.
  No schedule or personal data is collected. On first install the widget
  uses Asia/Tokyo until you open the app once.
  プライバシー：ウィジェットは開発者のバックエンド
  （`calwatch-backend.syamcspublic.workers.dev`）からカレンダー文字列を
  取得し、表示設定（言語・週開始・タイムゾーン名）だけをクエリで
  送ります。予定や個人情報は収集しません。初回インストール直後は
  アプリを一度開くまでウィジェットはAsia/Tokyo既定で表示されます。
- 0.6.30: replaced Date Format with a top-level Language setting
  (English / Japanese). English shows `Sat, 3 Apr 2027 07:03:08` and
  `Apr 2027`; Japanese keeps the previous Wareki expression. Old saved
  Date Format values migrate (Wareki → Japanese, others → English).
  Added an optional rich calendar prototype (default off) that draws the
  plugin calendar as an image; the widget stays plain text. `app.json`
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

Plain glasses views use the fixed system font, half-width characters, and
`[28]`-style brackets around today. The optional rich calendar prototype
(plugin only, default off) draws the grid as an image instead. There is
no holiday display.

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
| Tap + long press | Open the glasses menu (Scroll Lock, Language, Week Starts On, Rich Calendar). Menu items show the value you will switch to, not the current value, in the current display language. |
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
(`calwatch.headerPositionIndex`).

| Setting | Values | Applies to |
|---|---|---|
| Language | English / Japanese | Top-level setting, first on the phone screen. Weekday, month name, month line, date line, and glasses menu wording everywhere; see below |
| Header Position | 7 positions (see above) | Plugin header-only view |
| Rich Calendar (Prototype) | On / Off (default Off) | Plugin calendar body only; widget and header-only view stay plain text |
| Week Starts On | Sunday / Monday / Saturday | Phone preview, plugin, widget card, expanded view |
| Scroll Lock | On / Off | While on, scrolling on the glasses changes neither the month nor the header position |
| Time Zone | Auto (System) / Tokyo / Singapore / London / Paris-Berlin / New York / Chicago / Los Angeles / Honolulu / Sydney / UTC | Phone preview, plugin, widget card, expanded view. Phone screen only; not in the glasses menu |

### Language in detail

Language is the top-level setting. It drives the weekday labels, month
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

### Rich calendar prototype

Rich Calendar (default off, phone setting and glasses menu) draws the
plugin calendar body — month line, weekday row, and the six week rows —
as an image: a circled today instead of `[28]` brackets, dimmed weekend
columns, and faint rules. The header clock stays plain text and updates
every second; the image is regenerated and sent only when the month,
settings, or date change, never per second. If the glasses reject the
image page, the plugin falls back to the plain text page.

Measured limits behind the scope (pinned in `tests/calwatch.test.mjs`):

- The grid area is 322×224px. Plugin image containers allow at most
  288×144px and 4 per view, so the canvas is split into four 161×112px
  tiles (2×2) plus header and input-capture text containers: 6
  containers total, versus 8 text containers in plain mode.
- Each tile is an 18,212-byte grayscale PNG (stored DEFLATE, no
  compression), 72,848 bytes for all four, sent only on change.
- The widget stays plain text: widget image containers are at most
  100×100px × 4, reaching only 200×200px — short of the 322×224px grid
  in both dimensions — and the widget layout is a static declaration, so
  adding image containers there would also change the default plain
  mode. The header-only view also stays plain text so its position
  cycle is unchanged.
- Glyphs come from a pre-rendered atlas generated from OFL fonts (Noto
  Sans SemiBold and Noto Sans CJK JP; see `licenses/` and
  `scripts/generate-rich-font-atlas.py`), following the Next Ride atlas
  method. That atlas itself only carries digits and a few letters, so it
  could not render weekday/month names or Japanese kanji. No font file
  ships and nothing is fetched at runtime; the atlas data is text
  (base64), so it travels through the normal source push.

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
│   ├── rich-calendar.ts      # Rich calendar prototype: atlas rendering, PNG tiles
│   └── rich-font-atlas-data.ts # Generated glyph atlas (base64 text)
├── public/widget/
│   ├── layout.json           # Widget card / expanded layout (header + 7 column containers)
│   ├── manifest.json         # Widget data source, bindings, config, preview defaultData
│   └── icon.png              # Widget icon (24×24)
├── backend/
│   ├── worker.js             # Calendar generation API (Cloudflare Workers, production)
│   └── server.cjs            # Same responses in Node, for local checks
├── scripts/
│   ├── make-listing-icon.mjs # Generates the Even Hub listing icon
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
    ?api=2&appVersion=0.6.30&language=en|ja&weekStart=0|1|6
    &timeZone=America/New_York
```

- The response contains `header` / `col0`–`col6` for the card and
  `headerExpanded` / `ecol0`–`ecol6` for the expanded view. Column strings
  are identical between the two; the expanded header adds the date and time.
- `?year=2026&month=12` is also accepted for manual checks. Missing or
  invalid values fall back to the defaults (English, Sunday start,
  `Asia/Tokyo`). The `timeZone` value is validated with `Intl` before
  use. The response is about 1.1KB, far below the 256KB widget limit.
- Version negotiation (0.6.30): the widget declares `api=2`, the
  compatibility contract for the display logic, plus `appVersion` for
  diagnostics. The backend switches logic on `api` only, so a version
  bump that does not change the contract needs no backend branch.
  Requests without `api` (the published 0.6.29 widget, which sends the
  legacy `dateFormat=ymd|mdy|wareki`) keep the exact 0.6.29
  expressions, so deploying the backend ahead of the app release never
  changes what existing users see. Unknown future `api` values clamp
  to the newest known contract. Only a declared `api=2` request gets
  the language-based expressions.
- Settings reach the widget through the official config mechanism:
  `manifest.json` declares `config.source.localStorage` entries that the
  Even app passes as query parameters. The app mirrors the values into
  `calwatch.widget.api` / `calwatch.widget.appVersion` /
  `calwatch.widget.language` / `calwatch.widget.weekStart` /
  `calwatch.widget.timeZone` for this purpose. The config entries are not
  `required`, so the widget still loads with defaults before the app has
  ever been opened; until the updated app has been opened once and
  mirrored `api=2`, the widget keeps the legacy expressions, which is
  the safe side of the negotiation.
- The endpoint handles no personal data. Do not bundle secrets or API keys
  into the `.ehpk` package.

`backend/server.cjs` returns the same responses locally
(`node backend/server.cjs`, port 3001) for checking generation logic
without deploying.

### Text layout on the glasses

The plain glasses text is a fixed system font (size 20, line height 28px,
top-left aligned); custom fonts are not available for text. Widget image
containers (max 100×100px, at most 4 per view) cannot cover a whole
calendar, so the widget grid is drawn as text. The plugin rich prototype
is the one image exception (see above).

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
evenhub promote 0.6.30 --to beta --package-id com.syamcs.calwatch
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
| Text containers | At most 8 per view (plain views use exactly 8; rich plugin uses 2 text + 4 image) |
| Image containers | At most 4 per view; plugin max 288×144px each, widget max 100×100px each |
| Widget response | At most 256KB (this app: about 1.1KB) |
| Widget endpoint | HTTPS required for release packages |
| Font | Fixed system font, size 20, line height 28px for text; rich prototype uses a pre-rendered glyph atlas |

Notifications are not implemented. The calendar shows dates only — no
events, holidays, or schedule data — and no personal information is
collected or sent anywhere.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE)
file for details. The rich calendar glyph atlas was rendered from OFL
fonts (Noto Sans SemiBold, Noto Sans CJK JP); their licence texts are in
`licenses/`.
