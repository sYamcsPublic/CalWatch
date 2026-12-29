// スマホ側画面とグラス側メニューで共有する設定。
// 保存はSDK localStorage（Evenアプリ側ストレージ）を優先する。
// ブラウザ標準localStorageはEvenアプリ更新で消え得るため使わない。
// 既存の配置位置キー calwatch.headerPositionIndex は従来どおり別キーで保持し、
// ここでは触らない（保存済みの配置位置を壊さないため）。
//
// Date Format の対象範囲（0.6.24で本人が訂正した仕様）:
// - 年月の行（プラグイン／タップ時全画面では二行目、ウィジェット
//   カードでは年月のみの一行目）の表現を変える。
// - M/D/YYYY のときは、年月日曜時分秒の行（プラグイン／スマホ側
//   プレビューは秒まで、タップ時全画面は時分まで）の日付の並びも
//   M/D/YYYY に合わせる。YYYY/MM/DD と和暦では YYYY/M/D のまま。
// - 和暦のときだけ曜日表記を日本語（日〜土）にする。曜日行も同じ。
// - 和暦の年月は「令和8年12月」のように表す。元号は固定文字列では
//   なく、Intl の日本暦（ja-JP-u-ca-japanese）から取得する
//   （formatWarekiMonth 参照）。
//
// ウィジェットへの反映:
// ウィジェットのデータ取得はEvenアプリが行うため、設定JSONそのものは
// 渡せない。公式の config 方式（manifest.json の config.source.localStorage
// → data.request.query）で渡すため、dateFormat / weekStart と、実効
// タイムゾーン（IANA名、例: Asia/Tokyo）は単独キーにもミラー保存する
// （main.ts の saveSettings）。required にはしない（未保存でも
// ウィジェットが既定値で取得できるようにするため）。
// ウィジェットはバックエンド生成のため、タイムゾーンを渡さないと
// 海外ユーザーにも日本時間が表示されてしまう（0.6.26で修正）。
//
// タイムゾーン設定（0.6.27）:
// スマホ側画面だけで設定する（グラス側メニューには入れない）。
// 既定値 auto はスマホのシステム設定に合わせる。代表的な地域を
// 手動選択した場合は世界時計として、プラグイン・スマホ側プレビュー・
// ウィジェット・タップ時全画面のすべてをその地域の現地時間で表示する。
// スマホ本体のタイムゾーン設定を変えなくても確認・利用できる。

export type DateFormat = 'ymd' | 'mdy' | 'wareki'

/** 週の始まり（0=日曜 / 1=月曜 / 6=土曜）。 */
export type WeekStart = 0 | 1 | 6

export interface CalWatchSettings {
  /** スクロールロック中は月送り・位置循環のスクロールを受け付けない。 */
  scrollLocked: boolean
  /** 日付の表示形式（対象範囲はファイル冒頭コメント参照）。 */
  dateFormat: DateFormat
  /** 週の始まり。スマホ・グラス・ウィジェット共通。 */
  weekStart: WeekStart
  /**
   * タイムゾーン選択。'auto' はスマホのシステム設定、それ以外は
   * IANA名（TIME_ZONE_OPTIONS の値）。スマホ側画面だけで変更する。
   */
  timeZone: string
}

export const SETTINGS_STORAGE_KEY = 'calwatch.settings.v1'

/** ウィジェット config 用のミラーキー（manifest.json と一致させる）。 */
export const WIDGET_DATE_FORMAT_KEY = 'calwatch.widget.dateFormat'
export const WIDGET_WEEK_START_KEY = 'calwatch.widget.weekStart'
export const WIDGET_TIME_ZONE_KEY = 'calwatch.widget.timeZone'

/**
 * スマホのシステム設定のタイムゾーン（IANA名、例: Asia/Tokyo、
 * America/New_York）。取得できない環境では空文字を返す。
 */
export function getDeviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    return ''
  }
}

/**
 * スマホ側画面のタイムゾーン選択肢（英語を先、日本語を後）。
 * auto のラベルにはスマホ側画面でシステム設定の地域名を添える。
 */
export const TIME_ZONE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'auto', label: 'Auto (System) / 自動（システム設定）' },
  { value: 'Asia/Tokyo', label: 'Tokyo, Japan / 東京・日本' },
  { value: 'Asia/Singapore', label: 'Singapore / シンガポール' },
  { value: 'Europe/London', label: 'London, UK / ロンドン・英国' },
  { value: 'Europe/Paris', label: 'Paris / Berlin / パリ・ベルリン' },
  { value: 'America/New_York', label: 'New York, US / ニューヨーク・米国' },
  { value: 'America/Chicago', label: 'Chicago, US / シカゴ・米国' },
  { value: 'America/Los_Angeles', label: 'Los Angeles, US / ロサンゼルス・米国' },
  { value: 'Pacific/Honolulu', label: 'Honolulu, US / ホノルル・米国' },
  { value: 'Australia/Sydney', label: 'Sydney, Australia / シドニー・オーストラリア' },
  { value: 'UTC', label: 'UTC / 協定世界時' },
]

export function isTimeZoneSelection(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    TIME_ZONE_OPTIONS.some((option) => option.value === value)
  )
}

/**
 * 実効タイムゾーン（IANA名）。auto のときはスマホのシステム設定。
 * システム設定を取得できない環境では空文字を返し、呼び出し側は
 * WebView のローカル時刻／バックエンド側の既定値に任せる。
 */
export function resolveTimeZone(settings: CalWatchSettings): string {
  if (settings.timeZone !== 'auto') return settings.timeZone
  return getDeviceTimeZone()
}

export interface ZonedDateTimeParts {
  year: number
  month: number
  day: number
  /** 曜日（0=日曜）。 */
  dow: number
  hour: number
  minute: number
  second: number
}

/**
 * 指定タイムゾーンでの現在日時。空文字・不正値のときは WebView の
 * ローカル時刻（スマホのシステム設定）を返す。文字列の桁数構成は
 * タイムゾーンによらず同じ（時だけ1〜2桁）なので、中央寄せ・
 * 右寄せのパディング計算は従来のまま合う。
 */
export function getZonedNowParts(
  timeZone: string,
  now: Date = new Date()
): ZonedDateTimeParts {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(now)
      const get = (type: string) =>
        Number(parts.find((part) => part.type === type)?.value)
      const year = get('year')
      const month = get('month')
      const day = get('day')
      return {
        year,
        month,
        day,
        dow: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
        hour: get('hour') % 24,
        minute: get('minute'),
        second: get('second'),
      }
    } catch {
      // 不正なタイムゾーン名はローカル時刻へ落とす。
    }
  }
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
    dow: now.getDay(),
    hour: now.getHours(),
    minute: now.getMinutes(),
    second: now.getSeconds(),
  }
}

export const DEFAULT_SETTINGS: CalWatchSettings = {
  scrollLocked: false,
  dateFormat: 'ymd',
  weekStart: 0,
  timeZone: 'auto',
}

/** スマホ側の表示順・グラスメニューの循環順（0.6.23で並び替え）。 */
export const DATE_FORMATS: readonly DateFormat[] = ['ymd', 'mdy', 'wareki']

export const DATE_FORMAT_LABELS: Record<DateFormat, string> = {
  ymd: 'YYYY/MM/DD',
  mdy: 'M/D/YYYY',
  wareki: 'Wareki / 和暦',
}

/** グラスメニュー用（切り替え先表示、32バイト以内）。 */
export const DATE_FORMAT_MENU_LABELS: Record<DateFormat, string> = {
  ymd: 'YYYY/MM/DD',
  mdy: 'M/D/YYYY',
  wareki: 'Wareki',
}

export function nextDateFormat(current: DateFormat): DateFormat {
  const index = DATE_FORMATS.indexOf(current)
  return DATE_FORMATS[(index + 1) % DATE_FORMATS.length]
}

/** スマホ側の表示順・グラスメニューの循環順。 */
export const WEEK_STARTS: readonly WeekStart[] = [0, 1, 6]

export const WEEK_START_LABELS: Record<WeekStart, string> = {
  0: 'Sunday / 日曜日',
  1: 'Monday / 月曜日',
  6: 'Saturday / 土曜日',
}

export const WEEK_START_SHORT_LABELS: Record<WeekStart, string> = {
  0: 'Sun',
  1: 'Mon',
  6: 'Sat',
}

export function nextWeekStart(current: WeekStart): WeekStart {
  const index = WEEK_STARTS.indexOf(current)
  return WEEK_STARTS[(index + 1) % WEEK_STARTS.length]
}

export function parseSettings(raw: string): CalWatchSettings {
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    const parsed = JSON.parse(raw) as Partial<CalWatchSettings>
    return {
      scrollLocked: parsed.scrollLocked === true,
      dateFormat: DATE_FORMATS.includes(parsed.dateFormat as DateFormat)
        ? (parsed.dateFormat as DateFormat)
        : DEFAULT_SETTINGS.dateFormat,
      weekStart: WEEK_STARTS.includes(parsed.weekStart as WeekStart)
        ? (parsed.weekStart as WeekStart)
        : DEFAULT_SETTINGS.weekStart,
      timeZone: isTimeZoneSelection(parsed.timeZone)
        ? parsed.timeZone
        : DEFAULT_SETTINGS.timeZone,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function serializeSettings(settings: CalWatchSettings): string {
  return JSON.stringify(settings)
}

export const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEKDAY_JA = ['日', '月', '火', '水', '木', '金', '土']

/** 曜日表記。和暦のときだけ日本語、それ以外は英語。 */
export function weekdayLabel(dow: number, format: DateFormat): string {
  return format === 'wareki' ? WEEKDAY_JA[dow] : WEEKDAY_EN[dow]
}

/**
 * 年月日曜時分秒の行の日付部分。
 * mdy のときだけ M/D/YYYY、それ以外（ymd / wareki）は YYYY/M/D。
 * 例: ymd・wareki 2026/12/28 / mdy 12/28/2026
 * どちらの並びも数字と '/' の集合は同じなので文字列幅は変わらず、
 * 中央寄せ・右寄せのパディングは従来計算のまま合う（0.6.24確認）。
 */
export function formatDatePart(
  year: number,
  month: number,
  day: number,
  format: DateFormat
): string {
  if (format === 'mdy') return `${month}/${day}/${year}`
  return `${year}/${month}/${day}`
}

// 和暦の元号取得（0.6.24）。「令和」固定ではなく、実行環境の
// Intl 日本暦（ICU の元号データ）から取得する。過去月へスクロール
// してもその月の元号になり、将来改元された場合は実行環境
// （Evenアプリ内WebView／Cloudflare Workers）の ICU が更新されれば
// 追従する。逆に、ICU が古い環境では新しい元号を知りようがない。
// 年月の行は月単位の表示なので、その月の15日で判定する
// （改元が月途中の月は、15日時点の元号で表す。例: 1989年1月は
// 1月8日から平成のため「平成元年1月」、2019年4月は「平成31年4月」、
// 2019年5月は「令和元年5月」）。
let warekiFormatter: Intl.DateTimeFormat | null | undefined

function getWarekiFormatter(): Intl.DateTimeFormat | null {
  if (warekiFormatter !== undefined) return warekiFormatter
  try {
    warekiFormatter = new Intl.DateTimeFormat('ja-JP-u-ca-japanese', {
      era: 'long',
      year: 'numeric',
      month: 'long',
    })
    // 日本暦が使えない環境では西暦表記に落ちるため、元号が
    // 取れているか一度だけ確かめる。
    const probe = warekiFormatter.format(new Date(2026, 11, 15))
    if (!probe.includes('年') || probe.startsWith('2026')) {
      warekiFormatter = null
    }
  } catch {
    warekiFormatter = null
  }
  return warekiFormatter
}

export function formatWarekiMonth(year: number, month: number): string {
  const formatter = getWarekiFormatter()
  if (formatter) {
    // ローカル日付で作り、同じローカル暦で整形するので
    // タイムゾーンで日付がずれない。
    return formatter.format(new Date(year, month - 1, 15))
  }
  // Intl 日本暦が使えない環境向けのフォールバック。
  // 表示範囲（1980〜2099年）で必要な元号だけを、改元日と
  // その月の15日との比較で判定する。
  const midMonth = year * 10000 + month * 100 + 15
  const eras = [
    { name: '令和', start: 20190501, startYear: 2019 },
    { name: '平成', start: 19890108, startYear: 1989 },
    { name: '昭和', start: 19261225, startYear: 1926 },
  ]
  const era = eras.find((e) => midMonth >= e.start) ?? eras[eras.length - 1]
  const eraYear = year - era.startYear + 1
  return `${era.name}${eraYear === 1 ? '元' : eraYear}年${month}月`
}

/**
 * 年月の行の文字列。
 * ymd: 2026/12 / mdy: 12/2026 / wareki: 令和8年12月
 */
export function formatMonthLine(
  year: number,
  month: number,
  format: DateFormat
): string {
  if (format === 'mdy') return `${month}/${year}`
  if (format === 'wareki') return formatWarekiMonth(year, month)
  return `${year}/${month}`
}

/**
 * スマホ側の表示例。日付行（年月日＋曜日）と年月行を分けて返す。
 * 和暦では日付行は YYYY/M/D のままで曜日だけ日本語になり、
 * 年月行が和暦になる。M/D/YYYY では両方の並びが変わる。
 * 例（2026-12-28 月曜）:
 * - ymd:    dateLine 2026/12/28(Mon) / monthLine 2026/12
 * - mdy:    dateLine 12/28/2026(Mon) / monthLine 12/2026
 * - wareki: dateLine 2026/12/28(月)  / monthLine 令和8年12月
 */
export function formatDateExample(
  date: Date,
  format: DateFormat
): { dateLine: string; monthLine: string } {
  const datePart = formatDatePart(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
    format
  )
  return {
    dateLine: `${datePart}(${weekdayLabel(date.getDay(), format)})`,
    monthLine: formatMonthLine(
      date.getFullYear(),
      date.getMonth() + 1,
      format
    ),
  }
}
