// スマホ側画面とグラス側メニューで共有する設定。
// 保存はSDK localStorage（Evenアプリ側ストレージ）を優先する。
// ブラウザ標準localStorageはEvenアプリ更新で消え得るため使わない。
// 既存の配置位置キー calwatch.headerPositionIndex は従来どおり別キーで保持し、
// ここでは触らない（保存済みの配置位置を壊さないため）。
//
// 言語設定（0.6.30、旧 Date Format を廃止）:
// - 言語が最上位の設定で、曜日・月名・年月行・日付行・グラスメニューの
//   表現をすべて決める。スマホ側画面の固定見出しだけは、設定を探せるよう
//   従来どおり英語先・日本語後の和英併記のままにする。
// - English: 日付行「Sat, 3 Apr 2027 07:03:08」（タップ時全画面は秒なし
//   「Sat, 3 Apr 2027 07:03」）、年月行「Apr 2027」、曜日 Sun〜Sat。
// - 日本語: 従来の和暦表示を維持する。日付行「2027/4/3(土)7:03:08」、
//   年月行「令和9年4月」、曜日 日〜土。元号は固定文字列ではなく
//   Intl の日本暦（ja-JP-u-ca-japanese）から取得する
//   （formatWarekiMonth 参照）。
// - 旧 dateFormat 保存値は移行判定にだけ使う: wareki → 日本語、
//   ymd / mdy → English。保存し直すときは dateFormat を書かない。
//   壊れた値・未知の値は既定値（English）へ落とし、起動を壊さない。
//
// リッチ表示（0.6.30試作、0.6.31でウィジェットへ拡張、0.6.34で
// 一本化）:
// - プラグインとウィジェット（カード／タップ時全画面）のカレンダー
//   本体は常に画像で描く（src/rich-calendar.ts、ウィジェットは
//   バックエンド生成）。切替スイッチは0.6.34で廃止し、旧設定に
//   richCalendar が残っていても読み捨てて壊れない（parseSettings）。
// - ダッシュボードの年月行だけはプレーンテキストで出す（カードは
//   header、全画面は ecol3 先頭行）。年月を画像から外した分、
//   200×200px画像の全高を曜日＋6週へ配分して間隔を広げた。
//   ヘッダーのみ表示とヘッダー時計はプレーンのまま。
//   ウィジェット画像は最大100×100px×4個のため200×200pxの専用
//   キャンバスで、静的レイアウトにはテキスト8個と画像4個を併記
//   する（旧プレーン列コンテナは戻しやすさのため宣言を残す）。
//   詳細は README の「Rich calendar」参照。
//
// ウィジェットへの反映:
// ウィジェットのデータ取得はEvenアプリが行うため、設定JSONそのものは
// 渡せない。公式の config 方式（manifest.json の config.source.localStorage
// → data.request.query）で渡すため、language / weekStart と、実効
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

export type Language = 'en' | 'ja'

/** 週の始まり（0=日曜 / 1=月曜 / 6=土曜）。 */
export type WeekStart = 0 | 1 | 6

export interface CalWatchSettings {
  /** 表示言語。曜日・月名・年月行・日付行・グラスメニューを決める。 */
  language: Language
  /** スクロールロック中は月送り・位置循環のスクロールを受け付けない。 */
  scrollLocked: boolean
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
export const WIDGET_LANGUAGE_KEY = 'calwatch.widget.language'
export const WIDGET_WEEK_START_KEY = 'calwatch.widget.weekStart'
export const WIDGET_TIME_ZONE_KEY = 'calwatch.widget.timeZone'
export const WIDGET_API_KEY = 'calwatch.widget.api'
export const WIDGET_APP_VERSION_KEY = 'calwatch.widget.appVersion'
/**
 * テスト表示のミラーキー（0.6.40）。プラグイン／スマホ側のテスト
 * 切替と連動し、'1' のときだけウィジェットリクエストに test=1 が
 * 乗り、バックエンドが2027年1月22日として応答する。状態自体は
 * 設定JSONに保存せず、起動時に '0' を書き直して通常へ戻す。
 */
export const WIDGET_TEST_KEY = 'calwatch.widget.test'
/**
 * 旧リッチ切替のミラーキー（0.6.34で切替廃止）。manifest の config
 * からは外したが、更新前の0.6.33ウィジェットが rich=0 のまま
 * 残らないよう、main.ts が '1' を書き続ける移行用に残す。
 */
export const WIDGET_RICH_KEY = 'calwatch.widget.richCalendar'

/**
 * バックエンドとの互換性契約としてのAPI版（0.6.30で導入）。
 * アプリ版そのものではなく、表示ロジックの契約が変わるときだけ
 * 上げる。バックエンドは api を宣言したリクエストだけ新ロジックに
 * し、未宣言（公開版0.6.29以前）は旧表現のまま返すため、
 * バックエンドを先行デプロイしても既存ユーザーの表示は変わらない。
 * api=2 は言語設定の表現（0.6.30）、api=3 はウィジェットの
 * リッチ画像（rich0〜rich3 応答フィールド、0.6.31）。0.6.34で
 * リッチ一本化し、api=3 は rich パラメータの有無・値によらず
 * 年月テキスト＋画像の新表現を返す（旧 rich=0 宣言の0.6.33
 * Betaも同じ新表現になる。公開0.6.29の未宣言と api=2 は不変）。
 * api=2 のクライアントには画像フィールド自体を返さない。
 */
export const BACKEND_API_VERSION = '3'
/** 診断用の併送。バックエンドのロジック切替には使わない。 */
export const APP_VERSION = '0.6.41'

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
 * ローカル時刻（スマホのシステム設定）を返す。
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
  language: 'en',
  scrollLocked: false,
  weekStart: 0,
  timeZone: 'auto',
}

/** スマホ側の表示順（英語を先、日本語を後）。 */
export const LANGUAGES: readonly Language[] = ['en', 'ja']

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English / 英語',
  ja: 'Japanese / 日本語',
}

export function nextLanguage(current: Language): Language {
  return current === 'en' ? 'ja' : 'en'
}

/** スマホ側の表示順・グラスメニューの循環順。 */
export const WEEK_STARTS: readonly WeekStart[] = [0, 1, 6]

export const WEEK_START_LABELS: Record<WeekStart, string> = {
  0: 'Sunday / 日曜日',
  1: 'Monday / 月曜日',
  6: 'Saturday / 土曜日',
}

export function nextWeekStart(current: WeekStart): WeekStart {
  const index = WEEK_STARTS.indexOf(current)
  return WEEK_STARTS[(index + 1) % WEEK_STARTS.length]
}

/**
 * 保存済み設定を読む。旧 dateFormat は移行判定にだけ使う
 * （wareki → 日本語、ymd / mdy → English）。language が保存済みなら
 * そちらを優先する。壊れたJSON・未知の値は既定値へ落とす。
 */
export function parseSettings(raw: string): CalWatchSettings {
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    const parsed = JSON.parse(raw) as Partial<CalWatchSettings> & {
      dateFormat?: unknown
    }
    const language: Language =
      parsed.language === 'en' || parsed.language === 'ja'
        ? parsed.language
        : parsed.dateFormat === 'wareki'
          ? 'ja'
          : DEFAULT_SETTINGS.language
    // 旧 richCalendar（0.6.33以前の切替）は読み捨てる。保存し直す
    // ときは書かないため、旧設定が残っていても壊れない（0.6.34）。
    return {
      language,
      scrollLocked: parsed.scrollLocked === true,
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
export const MONTH_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

/** 曜日表記。言語設定に従う。 */
export function weekdayLabel(dow: number, language: Language): string {
  return language === 'ja' ? WEEKDAY_JA[dow] : WEEKDAY_EN[dow]
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * 日付行（年月日曜時分秒の行）。withSeconds=false はタップ時全画面用。
 * - en: Sat, 3 Apr 2027 07:03:08 / Sat, 3 Apr 2027 07:03
 * - ja: 2027/4/3(土)7:03:08 / 2027/4/3(土)7:03（従来の和暦表示のまま）
 */
export function formatDateLine(
  parts: ZonedDateTimeParts,
  language: Language,
  withSeconds: boolean
): string {
  const seconds = withSeconds ? `:${pad2(parts.second)}` : ''
  if (language === 'ja') {
    return (
      `${parts.year}/${parts.month}/${parts.day}` +
      `(${WEEKDAY_JA[parts.dow]})` +
      `${parts.hour}:${pad2(parts.minute)}${seconds}`
    )
  }
  return (
    `${WEEKDAY_EN[parts.dow]}, ${parts.day} ${MONTH_EN[parts.month - 1]} ` +
    `${parts.year} ${pad2(parts.hour)}:${pad2(parts.minute)}${seconds}`
  )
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
 * en: Apr 2027 / ja: 令和9年4月
 */
export function formatMonthLine(
  year: number,
  month: number,
  language: Language
): string {
  if (language === 'ja') return formatWarekiMonth(year, month)
  return `${MONTH_EN[month - 1]} ${year}`
}

/**
 * スマホ側の表示例。日付行（年月日＋曜日＋時刻）と年月行を分けて返す。
 * 例（2027-04-03 土曜 07:03）:
 * - en: dateLine Sat, 3 Apr 2027 07:03 / monthLine Apr 2027
 * - ja: dateLine 2027/4/3(土)7:03      / monthLine 令和9年4月
 */
export function formatDateExample(
  parts: ZonedDateTimeParts,
  language: Language
): { dateLine: string; monthLine: string } {
  return {
    dateLine: formatDateLine(parts, language, false),
    monthLine: formatMonthLine(parts.year, parts.month, language),
  }
}

/**
 * グラスメニューの文言（切り替え先表示、32バイト以内）。
 * 文言は現在の言語で出す。言語切替だけは切り替え先の言語名を
 * その言語自身の表記で出す（読めない言語から戻れるように）。
 */
export function menuItemLabels(
  settings: CalWatchSettings,
  testMode = false
): {
  scrollLock: string
  language: string
  weekStart: string
  test: string
} {
  const nextWeek = nextWeekStart(settings.weekStart)
  if (settings.language === 'ja') {
    return {
      scrollLock: settings.scrollLocked
        ? 'スクロール解除'
        : 'スクロール固定',
      language: '言語：English',
      weekStart: `週開始：${WEEKDAY_JA[nextWeek]}曜`,
      // テスト表示（0.6.39）: 切り替え先を示す。テスト中は
      // 今日へ戻す項目になるため、誤って入っても同じ場所から戻せる。
      test: testMode ? 'テスト：今日に戻す' : 'テスト：1月22日',
    }
  }
  const WEEK_START_SHORT: Record<WeekStart, string> = {
    0: 'Sun',
    1: 'Mon',
    6: 'Sat',
  }
  return {
    scrollLock: settings.scrollLocked ? 'Unlock Scroll' : 'Lock Scroll',
    language: 'Language: 日本語',
    weekStart: `Week: ${WEEK_START_SHORT[nextWeek]}`,
    test: testMode ? 'Test: Back to today' : 'Test: Jan 22',
  }
}

/**
 * テスト表示（0.6.39、0.6.40でウィジェットへ拡張）: スマホ側画面の
 * 切替で、プラグインとウィジェット（グラスメニューの「テスト」は
 * 0.6.41でコメントアウト。文言とロジックは残置し、再有効化は
 * main.ts の buildMenuObject のコメントを外すだけ）
 * （カード・全画面）の今日を2027年1月22日（金）として描画する。
 * 二桁日付の今日マーカーを実機で確認するためのもので、状態は
 * 設定に保存せず、アプリ終了後の次回起動で通常に戻る。ウィジェットは
 * config経由の test=1 宣言があるリクエストだけ1月22日として応答し、
 * 宣言なし・旧版の応答は不変。時刻は実時刻のまま、日付だけを
 * 1月22日に置き換える。
 */
export const TEST_TODAY = { year: 2027, month: 1, day: 22 } as const
/** 2027年1月22日の曜日（0=日曜、金曜=5）。 */
export const TEST_TODAY_DOW = 5

/**
 * 日付行・年月行の実幅見積もり（中央寄せ・右寄せ共通）。
 * 半角空白5px、数字は'1'約8px・他約11.5px、'/'7px、'('7px、
 * ')'6px、':'約4px、曜日英字は実測表（Mon約37px・Fri約19px等、
 * 0.6.18シミュレータ画像実測）。月名の英字（Jan〜Dec）とカンマは
 * 同じ実測表の傾向に合わせた見積もりで実機未確認。パディングは
 * 空白5px単位のため、見積もりが数pxずれても開始位置は最大で
 * 空白1個分しか動かない。日本語の漢字・曜日は全角20px。
 * バックエンド（backend/worker.js・server.cjs）にも同じ表があり、
 * テストで一致を固定する。
 */
export const DATE_LINE_LETTER_PX: Record<string, number> = {
  S: 11.5, M: 16, T: 10.5, W: 15, F: 9,
  J: 9.5, A: 11, O: 11, N: 11, D: 11,
  u: 11, n: 10, e: 10, d: 10, h: 11, r: 7, i: 3, a: 10, t: 8, o: 11,
  b: 9.5, c: 8, g: 10, l: 4, p: 10, v: 9, y: 10,
}

export function dateLineWidthPx(
  text: string,
  normalizeDigits = false
): number {
  return [...text].reduce((a, c) => {
    if (c === ' ') return a + 5
    if ((c.codePointAt(0) ?? 0) > 127) return a + 20
    if (c === '1') return a + (normalizeDigits ? 11.5 : 8)
    if (c >= '0' && c <= '9') return a + 11.5
    if (c === '/') return a + 7
    if (c === '(') return a + 7
    if (c === ')') return a + 6
    if (c === ':') return a + 4
    if (c === ',') return a + 4
    if (c in DATE_LINE_LETTER_PX) return a + DATE_LINE_LETTER_PX[c]
    if (c >= 'A' && c <= 'Z') return a + 11
    return a + 10.5
  }, 0)
}

/**
 * 中央寄せ計算用の日付行幅（0.6.37校正）。
 * 0.6.18方式（数字をすべて11.5pxとして扱う）は開始位置こそ固定
 * できたが、「1」（実幅約8px）が多い日付・時刻ほど実幅を過大評価
 * し、中心が左へ寄っていた（例: 2027/1/2(土)11:51 は実測見積もり
 * で中心が約7px左、秒まで11:51:11だと約12px左）。
 * そこで、日付部分（その日は不変）は実幅で、時刻部分は桁ごとの
 * 平均実幅（「1」の出現頻度を織り込んだ期待値）で計算する。
 * 時刻の桁数（日本語の時が1桁か2桁か、秒の有無）だけで決まる
 * ため、秒・分・時が変わっても左パディングは変わらず、かくつきは
 * 出ない。中心は平均でほぼ合い、「1」が極端に多い瞬間だけ
 * 数px左に寄る（開始位置固定との両立限界）。
 * バックエンド（api=3）にも同じ計算があり、テストで一致を固定する。
 * 旧API（api未宣言・api=2）の応答は従来方式のまま変えない。
 */
export function dateLineCenteringWidthPx(text: string): number {
  const time = text.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (!time) return dateLineWidthPx(text)
  const prefix = text.slice(0, time.index)
  // 時の平均実幅: 1桁（0〜9）は約11.2px、2桁（00〜23）は約21.1px。
  // 分・秒（00〜59）は十の位約10.9px＋一の位約11.2pxで約22.1px。
  let width = dateLineWidthPx(prefix) + (time[1].length === 1 ? 11.2 : 21.1)
  width += 4 + 22.1 // :MM
  if (time[3]) width += 4 + 22.1 // :SS
  return width
}

/**
 * 日付行の中央寄せ。左パディングは日付と時刻の桁数だけで決まり、
 * 秒・分・時が変わっても開始位置が変わらない（0.6.18のかくつき
 * 対策を維持し、0.6.37で中心の左寄りを是正）。
 * 曜日・月名・日の桁数が変わる日付変更のときだけ変わり得る。
 */
export function centerDateLine(text: string, widthPx: number): string {
  const leftPad = Math.max(
    0,
    Math.round((widthPx - dateLineCenteringWidthPx(text)) / 2 / 5)
  )
  return ' '.repeat(leftPad) + text
}

/** 年月行の実幅見積もり（中央寄せの再計算用）。 */
export function monthLineWidthPx(text: string): number {
  return [...text].reduce((a, c) => {
    if (c === ' ') return a + 5
    if ((c.codePointAt(0) ?? 0) > 127) return a + 20
    if (c === '1') return a + 8
    if (c >= '0' && c <= '9') return a + 11.5
    if (c === '/') return a + 7
    if (c in DATE_LINE_LETTER_PX) return a + DATE_LINE_LETTER_PX[c]
    return a + 10.5
  }, 0)
}
