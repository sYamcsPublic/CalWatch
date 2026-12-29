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
- Current version: `0.6.29` (Beta)
- No account or calendar-service sign-in is required. The app only shows
  the calendar itself; it does not read your schedule.
- Requires Even Realities App 2.5.0 or later (for the dashboard widget).
- Privacy: the widget fetches calendar text from the developer's backend
  (`calwatch-backend.syamcspublic.workers.dev`), sending only display
  settings (date format, week start, time zone name) as query parameters.
  No schedule or personal data is collected. On first install the widget
  uses Asia/Tokyo until you open the app once.
  プライバシー：ウィジェットは開発者のバックエンド
  （`calwatch-backend.syamcspublic.workers.dev`）からカレンダー文字列を
  取得し、表示設定（書式・週開始・タイムゾーン名）だけをクエリで
  送ります。予定や個人情報は収集しません。初回インストール直後は
  アプリを一度開くまでウィジェットはAsia/Tokyo既定で表示されます。
- 0.6.29: declared `min_app_version: 2.5.0`, bilingual network permission
  description, widget manifest interval compatibility field, and earlier
  first draw on glasses (default settings first, then saved settings) with
  startup retry, so the glasses never stay blank while settings load.

![Cal Watch dashboard widget showing the December 2026 month grid, with today (the 28th) in brackets](docs/images/widget-preview.svg)

*The dashboard widget card: a full month grid with today in brackets.
ダッシュボードウィジェットカード：1か月分のグリッドと、括弧で示す今日の日付。*

## What you see / 表示内容

All glasses views use the fixed system font, half-width characters, and
`[28]`-style brackets around today. There is no holiday display.

| Surface | Size | Header | Notes |
|---|---|---|---|
| Dashboard widget card | 352×288 | Month line only, e.g. `2026/12` | Always the current month in the selected time zone. Refreshed every 60 seconds. |
| Widget expanded view | 576×288 | Date line with time (to the minute) + month line | Opened by tapping the widget. Seconds cannot be shown because widget data refreshes at most every 60 seconds. |
| Plugin | 576×288 | Date line with seconds + month line | Generated locally in the plugin; the clock updates every second and "today" follows midnight. You can browse other months. |
| Phone settings screen | Even app WebView | Current-month preview | Settings changes are reflected in the preview immediately. |

The header lines look like this (Monday, 28 December 2026, default
settings). The month grid under them is the one in the image above.

- Date line (plugin, with seconds): `2026/12/28(Mon)17:50:24`
- Month line: `2026/12`

The dashboard card shows only the month line above the grid; the expanded
view and the plugin show both lines.

## Controls / 操作

| Gesture | Action |
|---|---|
| Swipe up | Previous month. In header-only view, move the header to the previous position. |
| Swipe down | Next month. In header-only view, move the header to the next position. |
| Tap | If another month is shown, return to this month. If this month is shown, toggle between the calendar and the header-only view. |
| Tap + long press | Open the glasses menu (Scroll Lock, Date Format, Week Starts On). Menu items show the value you will switch to, not the current value. |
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
| Header Position | 7 positions (see above) | Plugin header-only view |
| Date Format | `YYYY/MM/DD` / `M/D/YYYY` / `Wareki / 和暦` | Month line everywhere; see below |
| Week Starts On | Sunday / Monday / Saturday | Phone preview, plugin, widget card, expanded view |
| Scroll Lock | On / Off | While on, scrolling on the glasses changes neither the month nor the header position |
| Time Zone | Auto (System) / Tokyo / Singapore / London / Paris-Berlin / New York / Chicago / Los Angeles / Honolulu / Sydney / UTC | Phone preview, plugin, widget card, expanded view. Phone screen only; not in the glasses menu |

### Date Format in detail

Date Format changes the month line (the second line in the plugin and
expanded view, the only header line on the widget card). With `M/D/YYYY`
the date line follows the same order. With Wareki the month line uses the
Japanese era and weekday labels become Japanese, while the date line stays
in `YYYY/M/D` order.

| Format | Date line example | Month line example | Weekdays |
|---|---|---|---|
| `YYYY/MM/DD` | `2026/12/28(Mon)` | `2026/12` | Sun–Sat |
| `M/D/YYYY` | `12/28/2026(Mon)` | `12/2026` | Sun–Sat |
| `Wareki / 和暦` | `2026/12/28(月)` | `令和8年12月` | 日–土 |

The era is not hard-coded. It comes from the runtime's Japanese calendar
data (`Intl.DateTimeFormat` with `ja-JP-u-ca-japanese`), so browsing to a
past month shows that month's era — for example April 2019 is `平成31年4月`
and May 2019 is `令和元年5月` — and a future era change is followed once
the runtime's calendar data is updated. The month line is judged by the
15th of the month, so a month in which the era changes mid-month is shown
with the era in effect on the 15th. A small era table is kept as a fallback
for runtimes without Japanese calendar support.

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
│   └── settings.ts           # Shared settings, date/week formatting, Wareki era handling
├── public/widget/
│   ├── layout.json           # Widget card / expanded layout (header + 7 column containers)
│   ├── manifest.json         # Widget data source, bindings, config, preview defaultData
│   └── icon.png              # Widget icon (24×24)
├── backend/
│   ├── worker.js             # Calendar generation API (Cloudflare Workers, production)
│   └── server.cjs            # Same responses in Node, for local checks
├── scripts/
│   └── make-listing-icon.mjs # Generates the Even Hub listing icon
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
    ?dateFormat=ymd|mdy|wareki&weekStart=0|1|6&timeZone=America/New_York
```

- The response contains `header` / `col0`–`col6` for the card and
  `headerExpanded` / `ecol0`–`ecol6` for the expanded view. Column strings
  are identical between the two; the expanded header adds the date and time.
- `?year=2026&month=12` is also accepted for manual checks. Missing or
  invalid values fall back to the defaults (`YYYY/MM/DD`, Sunday start,
  `Asia/Tokyo`). The `timeZone` value is validated with `Intl` before use.
- Settings reach the widget through the official config mechanism:
  `manifest.json` declares `config.source.localStorage` entries that the
  Even app passes as query parameters. The app mirrors the values into
  `calwatch.widget.dateFormat` / `calwatch.widget.weekStart` /
  `calwatch.widget.timeZone` for this purpose. The config entries are not
  `required`, so the widget still loads with defaults before the app has
  ever been opened.
- The endpoint handles no personal data. Do not bundle secrets or API keys
  into the `.ehpk` package.

`backend/server.cjs` returns the same responses locally
(`node backend/server.cjs`, port 3001) for checking generation logic
without deploying.

### Text layout on the glasses

The glasses text is a fixed system font (size 20, line height 28px,
top-left aligned); custom fonts are not available, and image containers
(max 100×100px, at most 4 per view) cannot cover a whole calendar, so the
grid is drawn as text.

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
  position does not jump as seconds change. `M/D/YYYY` only reorders the
  same digits and slashes, so its width — and padding — matches
  `YYYY/MM/DD`. The Wareki month line is wider (four kanji) and is centered
  with fewer leading spaces; Japanese weekday labels are centered likewise.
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
```

### Release sequence

Bump the version in both `app.json` and `package.json` first, then run the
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
evenhub promote 0.6.29 --to beta --package-id com.syamcs.calwatch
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
| Text containers | At most 8 per view (every view here uses exactly 8) |
| Image containers | At most 4 per view (unused) |
| Widget endpoint | HTTPS required for release packages |
| Font | Fixed system font, size 20, line height 28px; no custom fonts |

Notifications are not implemented. The calendar shows dates only — no
events, holidays, or schedule data — and no personal information is
collected or sent anywhere.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE)
file for details.
