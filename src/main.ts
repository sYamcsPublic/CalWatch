// Even G2 カレンダー プラグイン画面
//
// 公式ドキュメントで確認した仕様（2026-12-14閲覧）:
// - Your First App (Last updated: 2026-11-28)
//   https://hub.evenrealities.com/docs/get-started/quickstart/first-app
//   waitForEvenAppBridge() を待ってから他のSDKメソッドを呼ぶ。
//   createStartUpPageContainer で576×288キャンバスにコンテナを置く。
//   isEventCapture: 1 のコンテナが入力を受ける。
//   テキストコンテナのタップは event.sysEvent、スクロール境界は
//   event.textEvent に届く。CLICK_EVENT(0)は省略されうるため
//   sysEvent の存在を確認してから ?? CLICK_EVENT で補う。
//   textContainerUpgrade がちらつきのないテキスト更新。
//   ルートページのダブルタップは shutDownPageContainer(1)
//   （システムの終了確認ダイアログ）が必須。
// - Device APIs (Last updated: 2026-11-28)
//   https://hub.evenrealities.com/docs/build/device-apis
//   CLICK_EVENT=0 / SCROLL_TOP_EVENT=1（スワイプ上）/
//   SCROLL_BOTTOM_EVENT=2（スワイプ下）/ DOUBLE_CLICK_EVENT=3 /
//   LONG_PRESS_EVENT=9 / LONG_PRESS_RELEASE_EVENT=10
//   （長押しはSDK 0.0.14+、Even App 2.2.9+）。
//   入力を受け取るコンテナは1ページに1つだけ。
//   setLocalStorage(key, value) / getLocalStorage(key) で保存・読み戻し。
//   タップ直後の長押しはOSのコンテキストメニューに取られるため、
//   長押しは補助操作として扱い、唯一の経路にはしない。
// - Display & UI System (Last updated: 2026-11-20)
//   画像4個＋その他8個まで。テキストは左上揃え、フォントサイズや
//   配置の指定はできない。文字数上限は create 1,000 / upgrade 2,000。
//
// 操作:
// - スワイプ上 (SCROLL_TOP_EVENT)    : 前月へ（ヘッダのみ表示中は表示位置を前へ）
// - スワイプ下 (SCROLL_BOTTOM_EVENT) : 翌月へ（ヘッダのみ表示中は表示位置を次へ）
//   ヘッダのみ表示中の位置循環: 上中央→右上→上下左右中央→左下→
//   下中央→右下→左上→上中央…（下スクロールで次、上スクロールで前）
// - タップ (CLICK_EVENT)             : 今月以外を表示中は今月へ戻る。
//                                      今月を表示中はヘッダのみ表示
//                                      （年月日曜時分秒のみ）と
//                                      ヘッダ＋今月カレンダーを切り替える
// - 長押し (LONG_PRESS_EVENT)        : 今月へ戻る（補助。OSメニューと競合しうる）
// - ダブルタップ (DOUBLE_CLICK_EVENT): 終了確認ダイアログ（公式必須）
//
//
// 表示はバックエンドに依存せず、このファイル内で生成する。
// カレンダー本体はリッチ画像で、今日はセル内の角丸四角囲み
// （旧プレーンの [17] 括弧強調は画像が拒否されたときの
// フォールバックとヘッダーのみ表示に残る）。ヘッダーは
// 年月日時分秒を毎秒更新する。0.6.30で言語設定（English／
// 日本語）を入れ、リッチ表示の試作を追加した。0.6.31で
// ウィジェット（カード／タップ時全画面、バックエンド生成）にも
// 広がり、0.6.34で切替を廃止してリッチ一本化した（ダッシュ
// ボードの年月行だけプレーンテキスト、ウィジェットもLight化）。
// 操作案内と「今日の日付」パネルは廃止。月送りは保存せず、
// ダッシュボード表示とは連動しない（ダッシュボードは常に今月）。
//
// 0.6.0で実機・シミュレータ表示確認済み（2026-12-18）。

import {
  waitForEvenAppBridge,
  TextContainerProperty,
  TextContainerUpgrade,
  ImageContainerProperty,
  ImageRawDataUpdate,
  CreateStartUpPageContainer,
  RebuildPageContainer,
  OsEventTypeList,
  MenuContainerProperty,
  MenuItemProperty,
} from '@evenrealities/even_hub_sdk'
import './phone.css'
import { initPhoneUi } from './phone-ui'
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  TEST_TODAY,
  TEST_TODAY_DOW,
  APP_VERSION,
  BACKEND_API_VERSION,
  WIDGET_API_KEY,
  WIDGET_APP_VERSION_KEY,
  WIDGET_LANGUAGE_KEY,
  WIDGET_RICH_KEY,
  WIDGET_TEST_KEY,
  WIDGET_TIME_ZONE_KEY,
  WIDGET_WEEK_START_KEY,
  centerDateLine,
  dateLineWidthPx,
  formatDateLine,
  formatMonthLine,
  getZonedNowParts,
  menuItemLabels,
  monthLineWidthPx,
  nextLanguage,
  nextWeekStart,
  parseSettings,
  resolveTimeZone,
  serializeSettings,
  weekdayLabel,
  type CalWatchSettings,
  type Language,
  type WeekStart,
} from './settings'
import { renderRichCalendarTiles } from './rich-calendar'

const MIN_YEAR = 1980
const MAX_YEAR = 2099

// コンテナID（create と upgrade で一致させる）
const ID_HEADER = 1

type YearMonth = { year: number; month: number }

// テスト表示（0.6.39、0.6.40でウィジェットへ拡張）: スマホ側画面の
// 切替で連動する（グラスメニュー項目は0.6.41でコメントアウト。
// ロジックは残してあるため、buildMenuObject のコメントを外せば
// グラスメニューからも切り替えられる）。プラグインと
// ウィジェット（カード・全画面）の今日を2027年1月22日（金）として
// 描画し、二桁日付の今日マーカーを実機で確認できるようにする。
// ウィジェットへはミラーキー（test=1宣言）で伝え、宣言した
// リクエストだけバックエンドが1月22日として応答する。状態は設定
// JSONに保存せず、起動時の saveSettings がミラーを '0' へ戻すため、
// アプリを終了して開き直せば通常に戻る。
let testMode = false

function getToday(): { year: number; month: number; day: number } {
  if (testMode) return { ...TEST_TODAY }
  // 選択中タイムゾーン（auto はスマホのシステム設定）の「今日」。
  const now = getZonedNowParts(resolveTimeZone(settings))
  return { year: now.year, month: now.month, day: now.day }
}

function isValidYearMonth(year: number, month: number): boolean {
  return (
    Number.isInteger(year) &&
    year >= MIN_YEAR &&
    year <= MAX_YEAR &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12
  )
}

function shiftMonth(current: YearMonth, delta: number): YearMonth {
  const total = current.year * 12 + (current.month - 1) + delta
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  if (!isValidYearMonth(year, month)) return current
  return { year, month }
}

function formatDayCellHalf(day: number, isToday: boolean): string {
  const str = String(day)
  if (isToday) return (day < 10 ? '   [' : '  [') + str + ']'
  if (day === 1) return '     1'
  if (day < 10) return '    ' + str
  // 0.6.19試作: 11日も他の2桁と同じ空白3個（左へ約5px）。
  // 実測では中心は合っていたが左端の空きで右寄りに見えたため、
  // 他の1x日とそろえた見た目を実機判定する。戻す可能性あり。
  return '   ' + str
}

const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
// 曜日行の左空白数（0.6.18、シミュレータ画像実測で校正）。
// 曜日名の実幅がMon約37px〜Fri約19pxと大きく違うため、一律
// 空白1個ではTue/Thu/Fri/Satが列中心より左へ寄っていた。
// 列中心（ピッチ46pxの中央）に近づくよう曜日ごとに空白数を変える。
// 実測中心のずれ: Sun-3px / Mon0 / Tue-5→0 / Wed-1 / Thu-4→+1 /
// Fri-9→+1 / Sat-5.5→-0.5（空白5px単位の調整限界内）。
const WEEKDAY_PAD_SPACES = [1, 1, 2, 1, 2, 3, 2]

// 文字幅の校正（2026-12-18シミュレータ実測）: 576px幅で
// 「2026/12/18(Fri) 22:00:38」は実測約214px、半角空白は約5px。
// 空白以外1文字あたりの実測は約9.1px（(214-5)/23）なので、
// 見立てを9.1pxとする。0.6.6の8.9pxでは実幅を過小評価し、
// パディングが多めになって中央が右へ寄っていた。
// タップ時全画面（バックエンド、秒なし・分まで）は同じ式でも
// 文字列が短い分だけ誤差の積み重なりが小さく、正しい中央に
// 見えていた。プラグインは秒の分だけ長く誤差が大きいため、
// 中央寄せでは空白1個分（約5px）左へ補正して、タップ時
// 全画面の見え方に合わせる（centerDateLine）。
function textWidthPx(text: string): number {
  return [...text].reduce((a, c) => a + (c === ' ' ? 5 : 9.1), 0)
}

// 年月日曜時分秒の行の中央寄せ・実幅見積もりは settings.ts の
// centerDateLine / dateLineWidthPx（0.6.18実測校正、0.6.37で
// 日付は実幅・時刻は平均幅にし、秒が変わっても開始位置を
// 動かさず中心を合わせる）。
// 年月の行は0.6.8で空白1個分（約5px）左へ寄せる校正を入れた。
// monthLineInWideColumn が同じ校正を再現する。

function alignHalfWidthPx(
  text: string,
  widthPx: number,
  align: 'left' | 'center' | 'right'
): string {
  if (align === 'left') return text
  if (align === 'center') return centerDateLine(text, widthPx)
  // 右端に約10pxの余白を残す。見積もりは実幅寄りの
  // dateLineWidthPx を使う（上記コメント参照）。
  // 左寄せはパディングなしで見切れようがなく、中央寄せは
  // centerDateLine（文字種ごとの見積もり、0.6.15〜0.6.37校正）で計算する。
  const leftPad = Math.max(
    0,
    Math.floor((widthPx - 10 - dateLineWidthPx(text)) / 5)
  )
  return ' '.repeat(leftPad) + text
}

// ヘッダのみ表示中かどうか（今月表示中のタップで切り替える）。
// コンテナ構成は変えず、列コンテナを空にしてヘッダーを1行にする。
let headerOnly = false

// ヘッダのみ表示中の表示位置。スクロールで循環する。
// 縦位置は header コンテナの y 座標（上=6 / 中央=130 / 下=260、
// 行高28px・画面高288px）、横位置は空白パディングで表現する。
// コンテナ数は8個のまま増やさない。位置変更時は
// rebuildPageContainer で同じ8コンテナを作り直す（一瞬ちらつく）。
const HEADER_POSITIONS = [
  { align: 'center', y: 6 }, // 上中央（デフォルト）
  { align: 'right', y: 6 }, // 右上
  { align: 'center', y: 130 }, // 上下左右中央
  { align: 'left', y: 260 }, // 左下（下端288・マージンゼロ）
  { align: 'center', y: 260 }, // 下中央
  { align: 'right', y: 260 }, // 右下
  { align: 'left', y: 6 }, // 左上
] as const
let headerPositionIndex = 0

// スマホ側画面の選択肢表示用（英語を先、日本語を後）。
const HEADER_POSITION_LABELS = [
  'Top Center / 上中央',
  'Top Right / 右上',
  'Center / 中央',
  'Bottom Left / 左下',
  'Bottom Center / 下中央',
  'Bottom Right / 右下',
  'Top Left / 左上',
] as const

// スマホ側画面とグラス側メニューで共有する設定。
// タイムゾーンだけはスマホ側画面でのみ変更する（0.6.27、グラス側
// メニューには入れない）。保存はSDK localStorage。配置位置キーは
// 従来どおり別に保持する。
// 0.6.30で Date Format を廃止し、言語設定（English／日本語）を
// 入れた。曜日・月名・年月行・日付行・メニュー文言は言語に
// 従う（settings.ts参照）。グラスメニューの並びは0.6.34で
// スクロール操作・週開始・言語の順に整理した。
let settings: CalWatchSettings = { ...DEFAULT_SETTINGS }

// グラス側メニュー項目ID。文言は現在状態ではなく切り替え先を示す。
const MENU_ITEM_SCROLL_LOCK = 1
const MENU_ITEM_LANGUAGE = 2
const MENU_ITEM_WEEK_START = 3
// 旧 MENU_ITEM_RICH_CALENDAR = 4 は0.6.34の切替廃止で削除。
const MENU_ITEM_TEST = 5

function buildMenuObject(): MenuContainerProperty {
  const labels = menuItemLabels(settings, testMode)
  // 並びはスクロール操作・週開始・言語（0.6.34整理）。
  // テスト項目（0.6.39）は0.6.41でコメントアウトした。将来また
  // 実機テストをするときは、下のコメントを外すだけで再有効化
  // できる（MENU_ITEM_TEST のハンドラとテストロジックは残置）。
  // 既存項目の順序・手癖は変えない。
  return new MenuContainerProperty({
    menuItems: [
      new MenuItemProperty({
        itemID: MENU_ITEM_SCROLL_LOCK,
        itemName: labels.scrollLock,
      }),
      new MenuItemProperty({
        itemID: MENU_ITEM_WEEK_START,
        itemName: labels.weekStart,
      }),
      new MenuItemProperty({
        itemID: MENU_ITEM_LANGUAGE,
        itemName: labels.language,
      }),
      // new MenuItemProperty({
      //   itemID: MENU_ITEM_TEST,
      //   itemName: labels.test,
      // }),
    ],
  })
}

// ヘッダのみ表示の配置位置は保存し、次に入るとき・プラグインを
// 開き直したときに復元する（0.6.12）。保存できない環境では
// セッション内保持（変数の値）だけにフォールバックする。
const HEADER_POSITION_STORAGE_KEY = 'calwatch.headerPositionIndex'

function headerText(): string {
  const realNow = getZonedNowParts(resolveTimeZone(settings))
  // テスト表示中は日付だけを2027年1月22日（金）に置き換え、
  // 時刻は実時刻のまま出す（時計として読めるようにするため）。
  const now = testMode
    ? {
        ...realNow,
        year: TEST_TODAY.year,
        month: TEST_TODAY.month,
        day: TEST_TODAY.day,
        dow: TEST_TODAY_DOW,
      }
    : realNow
  // 言語で表現が変わる（en: Sat, 3 Apr 2027 07:03:08 /
  // ja: 2027/4/3(土)7:03:08）。中央寄せは日付を実幅、時刻を平均幅で
  // 計算するため、秒・分が変わっても開始位置は動かない
  // （0.6.37、centerDateLine）。曜日・月名・日の桁数が
  // 変わる日付変更のときだけパディングが変わり得る。
  const dateLine = formatDateLine(now, settings.language, true)
  if (headerOnly)
    return alignHalfWidthPx(dateLine, 576, HEADER_POSITIONS[headerPositionIndex].align)
  // ヘッダーは年月日曜時分秒の1行だけ（y=6）。
  // 年月の行は水曜列コンテナの先頭行へ移した（下記）。
  return centerDateLine(dateLine, 576)
}

// 重ね方式（0.6.10試作をシミュレータで判定し、0.6.11で正式化）:
// 年月日曜時分秒だけ12px上へ寄せ、年月は0.6.8時点の位置
// （y=46、空白1個分左寄せ校正込み）に残すため、左から4列目
// （列index=3。週開始が日曜なら水曜列）のコンテナを横に広げて
// 他の列に重ねる。0.6.23で週開始を変更できるようにしたため、
// 列は曜日ではなく表示位置（index）で扱う。
// - 4列目コンテナ: x=125, y=46, 幅324, 高さ224。
//   先頭行（y=46）が年月、2行目以降がその列の曜日・日付。
// - 年月のパディングは、576px幅ヘッダーでの centerMonthLine の
//   空白数から25個（125px分）引いた数にし、グリフ開始位置を
//   0.6.8と一致させる（例: 2026/12 は空白50個→25個、開始x=250）。
// - 4列目の曜日・日付行は空白28個（140px）を前置し、
//   125+140=265 で元の4列目x位置と一致させる。
// - 他の列は従来通り x=127+dow*46, y=74。ただし列コンテナ幅は56px
//   （ピッチ46pxより10px広く隣列へ重なる）。2桁の今日セル
//   '  [20]' は実幅約45pxで、46px幅では実機・プレビューで折り返して
//   今日と翌週の日付が1行下へずれた（2026-12-20確認、0.6.13で修正）。
//   幅を広げても左揃えの文字位置は変わらない。
// - zOrderIndex は水曜列を最下層（1）、他の列を2〜8、headerを9にし、
//   重なった領域でも他の列とheaderの文字が上に来るようにする。
//   年月の行（y=46〜74）は他の列（y=74〜）と重ならない。
// - 入力キャプチャは従来通り日曜列（ecol0）。
// 0.6.11でタップ時全画面（expanded）にも同じ方式を適用した。
const MONTH_COLUMN_INDEX = 3
const MONTH_COLUMN_X = 125
const MONTH_COLUMN_PAD_SPACES = 25
const MONTH_COLUMN_LINE_PREFIX = ' '.repeat(28)

function monthLineInWideColumn(year: number, month: number): string {
  // 年月の行（二行目）。en: Apr 2027 / ja: 令和9年4月。
  const text = formatMonthLine(year, month, settings.language)
  const baseText = `${year}/${month}`
  // 従来（YYYY/M）の校正済み開始位置を基準に、文字列幅の差の
  // 半分だけパディングを増減して中心をそろえる。YYYY/M のときは
  // 差が0で従来と完全に同じ位置になる。
  // 例: 2026/12 は空白25個（開始x=250）。Dec 2026 は幅が約14px広い
  // ため空白24個。令和8年12月 は幅が約38.5px広いため空白21個
  // （開始x=230、中心はほぼ同じ）。
  const basePad =
    Math.round((576 - textWidthPx(baseText)) / 2 / 5) -
    1 -
    MONTH_COLUMN_PAD_SPACES
  const pad = Math.max(
    0,
    basePad - Math.round((monthLineWidthPx(text) - monthLineWidthPx(baseText)) / 10)
  )
  return ' '.repeat(pad) + text
}

// スマホ側画面はbridge接続前から表示する（接続待ちで真っ白にしない）。
// 操作はbridge接続後に有効化する。
const phoneUi = initPhoneUi(HEADER_POSITION_LABELS, {
  onHeaderPositionChange: (index) => {
    if (index < 0 || index >= HEADER_POSITIONS.length) return
    headerPositionIndex = index
    void saveHeaderPosition()
    if (headerOnly) void rebuildCurrent()
    phoneUi.setStatus('Saved / 保存しました')
  },
  onScrollLockChange: (locked) => {
    settings = { ...settings, scrollLocked: locked }
    // スマホ側プレビューへ即時反映する（0.6.24）。
    phoneUi.updateSettings(settings)
    void saveSettings()
    // メニュー文言（切り替え先）を更新するため作り直す。
    void rebuildCurrent()
    phoneUi.setStatus('Saved / 保存しました')
  },
  onLanguageChange: (language: Language) => {
    settings = { ...settings, language }
    phoneUi.updateSettings(settings)
    void saveSettings()
    void rebuildCurrent()
    phoneUi.setStatus('Saved / 保存しました')
  },
  onWeekStartChange: (weekStart: WeekStart) => {
    settings = { ...settings, weekStart }
    phoneUi.updateSettings(settings)
    void saveSettings()
    void rebuildCurrent()
    phoneUi.setStatus('Saved / 保存しました')
  },
  onTestModeChange: (on: boolean) => {
    void setTestMode(on)
    phoneUi.setStatus(
      on
        ? 'Test view on / テスト表示オン（ウィジェット反映は最大60秒）'
        : 'Test view off / テスト表示オフ'
    )
  },
  onTimeZoneChange: (timeZone: string) => {
    // タイムゾーンはスマホ側画面だけで変更する（グラス側メニューには
    // 入れない、0.6.27）。今月を表示中だった場合は新しい現地の
    // 今月へ追従し、他月を閲覧中ならその月は変えない。
    const wasCurrentMonth =
      current.year === today.year && current.month === today.month
    settings = { ...settings, timeZone }
    today = getToday()
    if (wasCurrentMonth) {
      current = { year: today.year, month: today.month }
    }
    phoneUi.updateSettings(settings)
    void saveSettings()
    void rebuildCurrent()
    phoneUi.setStatus('Saved / 保存しました')
  },
})

const bridge = await waitForEvenAppBridge()

// 起動直後のグラス空白を避けるため（0.6.29）、設定・配置位置の
// 読み込み完了を待たず、既定設定で先に描画する。読み込みは
// 初回描画の後で行い、rebuildCurrent で反映する。設定未保存でも
// 既定値でカレンダーが出る現行挙動はそのまま維持する。
let today = getToday()
let current: YearMonth = { year: today.year, month: today.month }

// テスト表示の切替（0.6.40）。スマホ側画面からここを通り
// （グラスメニュー項目は0.6.41でコメントアウト）、プラグイン表示・スマホ側プレビュー・
// ウィジェット用ミラーをそろえる。入るときも戻るときも、その
// 「今日」の月を表示し、ヘッダーのみ表示中だった場合は
// カレンダー表示へ戻してマーカーを見せる。
async function setTestMode(on: boolean): Promise<void> {
  testMode = on
  headerOnly = false
  today = getToday()
  current = { year: today.year, month: today.month }
  phoneUi.updateTestMode(testMode)
  await saveSettings()
  await rebuildCurrent()
}

async function saveSettings(): Promise<void> {
  try {
    await bridge.setLocalStorage(
      SETTINGS_STORAGE_KEY,
      serializeSettings(settings)
    )
    // ウィジェット config 用のミラー（manifest.json の
    // config.source.localStorage → data.request.query で
    // バックエンドへ渡る）。設定画面を閉じるとEvenアプリが
    // 設定を読み直してウィジェットを再取得する（公式ドキュメント）。
    await bridge.setLocalStorage(WIDGET_API_KEY, BACKEND_API_VERSION)
    await bridge.setLocalStorage(WIDGET_APP_VERSION_KEY, APP_VERSION)
    await bridge.setLocalStorage(WIDGET_LANGUAGE_KEY, settings.language)
    // 旧リッチ切替のミラーは '1' 固定で書き続ける（0.6.34移行）。
    // manifest の config からは外したので新ウィジェットは送らない
    // が、更新前の0.6.33ウィジェットが rich=0 のまま残らない
    // ようにする（バックエンドも api=3 では rich を無視する）。
    await bridge.setLocalStorage(WIDGET_RICH_KEY, '1')
    // テスト表示のミラー（0.6.40）。'1' のときだけウィジェット
    // リクエストに test=1 が乗り、バックエンドが2027年1月22日
    // として応答する。起動時は testMode=false のままここを通る
    // ため、前回終了時に '1' が残っていても通常へ戻る。
    await bridge.setLocalStorage(WIDGET_TEST_KEY, testMode ? '1' : '0')
    await bridge.setLocalStorage(
      WIDGET_WEEK_START_KEY,
      String(settings.weekStart)
    )
    // 実効タイムゾーンも渡す（0.6.26、0.6.27で手動選択に対応）。
    // auto のときはスマホのシステム設定で、起動時と設定変更のたびに
    // 保存するので、旅行先でタイムゾーンが変わっても次にアプリを
    // 開いたときに追従する。手動選択のときはその地域を保存する。
    // auto でシステム設定を取得できないときは書かない（古い値を
    // 残す方が、既定値へ落ちるより現地に近いため）。
    const timeZone = resolveTimeZone(settings)
    if (timeZone) {
      await bridge.setLocalStorage(WIDGET_TIME_ZONE_KEY, timeZone)
    }
  } catch {
    // 保存できなくてもセッション内では設定を保持する。
  }
}

async function saveHeaderPosition(): Promise<void> {
  try {
    await bridge.setLocalStorage(
      HEADER_POSITION_STORAGE_KEY,
      String(headerPositionIndex)
    )
  } catch {
    // 保存できなくてもセッション内では位置を保持する。
  }
}


// レイアウト（576×288、上下左右中央寄せ）: ヘッダー＋曜日ごとの7列コンテナ。
// 列ピッチ46px×7=322px、左余白127px。入力は先頭列コンテナが受け取る。
// 列は表示位置（index 0〜6）で扱い、曜日は週開始設定から求める。
function buildColumnText(columnIndex: number): string {
  if (headerOnly) return ' '
  const dow = (settings.weekStart + columnIndex) % 7
  const isCurrentMonth =
    current.year === today.year && current.month === today.month
  const daysInMonth = new Date(current.year, current.month, 0).getDate()
  const firstDay = new Date(current.year, current.month - 1, 1).getDay()
  const offset = (firstDay - settings.weekStart + 7) % 7
  // 曜日行: 英語は曜日ごとの左空白（実測校正）、日本語1文字は
  // 全角20pxのため空白3個（15px）で列中心へ寄せる。
  const weekdayLine =
    settings.language === 'ja'
      ? '   ' + weekdayLabel(dow, settings.language)
      : ' '.repeat(WEEKDAY_PAD_SPACES[dow]) + WEEKDAY_EN[dow]
  const lines = [weekdayLine]
  for (let w = 0; w < 6; w++) {
    const day = w * 7 + columnIndex - offset + 1
    lines.push(
      day < 1 || day > daysInMonth
        ? ' '
        : formatDayCellHalf(day, isCurrentMonth && day === today.day)
    )
  }
  if (columnIndex === MONTH_COLUMN_INDEX) {
    return [
      monthLineInWideColumn(current.year, current.month),
      ...lines.map((line) => MONTH_COLUMN_LINE_PREFIX + line),
    ].join('\n')
  }
  return lines.join('\n')
}

function buildContainers() {
  return [
    new TextContainerProperty({
      xPosition: 0,
      yPosition: headerOnly ? HEADER_POSITIONS[headerPositionIndex].y : 6,
      width: 576,
      height: 28,
      borderWidth: 0,
      paddingLength: 0,
      containerID: ID_HEADER,
      containerName: 'header',
      content: headerText(),
      isEventCapture: 0,
      zOrderIndex: 9,
    }),
    ...[0, 1, 2, 3, 4, 5, 6].map((columnIndex) => {
      const isMonthColumn = columnIndex === MONTH_COLUMN_INDEX
      return new TextContainerProperty({
        xPosition: isMonthColumn ? MONTH_COLUMN_X : 127 + columnIndex * 46,
        yPosition: isMonthColumn ? 46 : 74,
        width: isMonthColumn ? 324 : 56,
        height: isMonthColumn ? 224 : 196,
        borderWidth: 0,
        paddingLength: 0,
        containerID: 2 + columnIndex,
        containerName: `ecol${columnIndex}`,
        content: buildColumnText(columnIndex),
        isEventCapture: columnIndex === 0 ? 1 : 0,
        // 4列目（年月入り広幅コンテナ）は最下層、他の列はその上。
        zOrderIndex: isMonthColumn ? 1 : 2 + columnIndex,
      })
    }),
  ]
}

// リッチ表示（0.6.34一本化）: プラグインのカレンダー本体を常に
// 画像タイル4枚（161×112px、プラグイン画像上限288×144px・4個
// 以内）で描く。ヘッダー（毎秒の時計）はテキストのまま。入力は
// 全面の透明なテキストコンテナが受け取る。コンテナはテキスト
// 2＋画像4＝6個で、ヘッダーのみ表示の8テキストコンテナとは
// 別構成。ヘッダーのみ表示ではリッチを使わず、従来の位置循環を
// そのまま維持する。画像の生成・送信は月送り・設定変更・
// 日付変更のときだけで、毎秒はヘッダーのテキスト更新のみ
// （renderCurrent / setInterval）。画像構成が実機に拒否された
// ときだけプレーン構成へ落とす安全弁は残す（rebuildCurrent）。
let richActive = false

function richEnabled(): boolean {
  return !headerOnly
}

function buildRichContainers() {
  const tiles = renderRichCalendarTiles({
    year: current.year,
    month: current.month,
    today,
    language: settings.language,
    weekStart: settings.weekStart,
  })
  return {
    tiles,
    textObject: [
      new TextContainerProperty({
        xPosition: 0,
        yPosition: 0,
        width: 576,
        height: 288,
        borderWidth: 0,
        paddingLength: 0,
        containerID: 2,
        containerName: 'capture',
        content: ' ',
        isEventCapture: 1,
        zOrderIndex: 0,
      }),
      new TextContainerProperty({
        xPosition: 0,
        yPosition: 6,
        width: 576,
        height: 28,
        borderWidth: 0,
        paddingLength: 0,
        containerID: ID_HEADER,
        containerName: 'header',
        content: headerText(),
        isEventCapture: 0,
        zOrderIndex: 9,
      }),
    ],
    imageObject: tiles.map(
      (tile, index) =>
        new ImageContainerProperty({
          xPosition: tile.xPosition,
          yPosition: tile.yPosition,
          width: tile.width,
          height: tile.height,
          containerID: tile.containerID,
          containerName: tile.containerName,
          zOrderIndex: 2 + index,
        })
    ),
  }
}

function buildRichPage() {
  const { tiles, textObject, imageObject } = buildRichContainers()
  return {
    tiles,
    page: new RebuildPageContainer({
      containerTotalNum: 6,
      textObject,
      imageObject,
      menuObject: buildMenuObject(),
    }),
  }
}

async function sendRichTiles(
  tiles: ReturnType<typeof renderRichCalendarTiles>
): Promise<void> {
  for (const tile of tiles) {
    await bridge.updateImageRawData(
      new ImageRawDataUpdate({
        containerID: tile.containerID,
        containerName: tile.containerName,
        imageData: tile.png,
      })
    )
  }
}

async function createStartUpWithRetry(): Promise<boolean> {
  // リッチ一本化（0.6.34）: 起動直後から画像構成で描く（設定
  // 読み込み前は既定設定、読み込み後に rebuildCurrent で反映）。
  // 画像構成が拒否されたときだけ旧プレーン構成で起動する。
  try {
    const { tiles, textObject, imageObject } = buildRichContainers()
    const result = await bridge.createStartUpPageContainer(
      new CreateStartUpPageContainer({
        containerTotalNum: 6,
        textObject,
        imageObject,
        menuObject: buildMenuObject(),
      })
    )
    if (result === 0) {
      // ページ自体はできたので、タイル送信に失敗しても起動成功と
      // する（設定読み込み後の rebuildCurrent で再送する）。
      try {
        await sendRichTiles(tiles)
        richActive = true
      } catch (error) {
        console.error('Cal Watch plugin: rich startup tiles failed:', error)
        richActive = false
      }
      return true
    }
    console.error(
      'Cal Watch plugin: rich createStartUpPageContainer failed:',
      result
    )
  } catch (error) {
    console.error('Cal Watch plugin: rich startup failed, plain fallback:', error)
  }
  richActive = false
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await bridge.createStartUpPageContainer(
      new CreateStartUpPageContainer({
        containerTotalNum: 8,
        textObject: buildContainers(),
        menuObject: buildMenuObject(),
      })
    )
    if (result === 0) return true
    console.error(
      'Cal Watch plugin: createStartUpPageContainer failed:',
      result
    )
    // 少し待って再試行する。空白のまま放置しないための保険。
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  return false
}

const startUpOk = await createStartUpWithRetry()
if (!startUpOk) {
  // 再試行しても描画できないときは、スマホ側に案内を出す。
  phoneUi.setStatus(
    'Could not draw on glasses. Please reopen the app. / グラスに表示できませんでした。アプリを開き直してください。'
  )
}

// 初回描画の後に設定・配置位置を読み込み、反映する（0.6.29）。
// 読み込みが遅い・固まっても、既定設定のカレンダーは既に出ている。
void (async () => {
  try {
    settings = parseSettings(
      await bridge.getLocalStorage(SETTINGS_STORAGE_KEY)
    )
  } catch {
    settings = { ...DEFAULT_SETTINGS }
  }
  try {
    const saved = await bridge.getLocalStorage(HEADER_POSITION_STORAGE_KEY)
    const parsed = Number.parseInt(saved, 10)
    if (
      Number.isInteger(parsed) &&
      parsed >= 0 &&
      parsed < HEADER_POSITIONS.length
    ) {
      headerPositionIndex = parsed
    }
  } catch {
    // 保存領域が使えない環境ではデフォルト（上中央）から始める。
  }
  // タイムゾーン設定で「今日」が変わる場合は今月へ追従する。
  const loadedToday = getToday()
  const wasCurrentMonth =
    current.year === today.year && current.month === today.month
  today = loadedToday
  if (wasCurrentMonth) {
    current = { year: today.year, month: today.month }
  }
  phoneUi.setReady(settings, headerPositionIndex)
  // 既存ユーザーのミラーキーを埋める（0.6.23より前は未保存のため）。
  // これがないとウィジェットは既定値（English・日曜始まり・Asia/Tokyo）
  // で取得する。タイムゾーンもここで保存されるため、更新後に一度
  // アプリを開くまではウィジェットは従来どおり日本時間で表示される。
  // 手動選択済みの場合は、その地域がここで改めて保存される。
  await saveSettings()
  if (startUpOk) await rebuildCurrent()
})()

async function renderCurrent(): Promise<void> {
  // リッチ表示中はカレンダー本体が画像のため、月・日付・設定の
  // 変化ではページを作り直してタイルを送り直す。毎秒の時計は
  // setInterval 側でヘッダーだけを更新するのでここには来ない。
  if (richActive && richEnabled()) {
    await rebuildCurrent()
    return
  }
  await bridge.textContainerUpgrade(
    new TextContainerUpgrade({
      containerID: ID_HEADER,
      containerName: 'header',
      content: headerText(),
    })
  )
  for (let columnIndex = 0; columnIndex < 7; columnIndex++) {
    await bridge.textContainerUpgrade(
      new TextContainerUpgrade({
        containerID: 2 + columnIndex,
        containerName: `ecol${columnIndex}`,
        content: buildColumnText(columnIndex),
      })
    )
  }
}

// 位置変更・ヘッダのみ表示の出入りで header の y/高さが変わるときは、
// 同じ8コンテナでページを作り直す。textContainerUpgrade では位置を
// 変えられないため。失敗したら通常のテキスト更新にフォールバックする。
// カレンダー表示では画像タイル構成で作り直し、タイルを送る。
// 画像構成が実機に拒否されたときだけプレーン構成へ落として
// 表示を守る（次回の作り直しで画像を再試行する）。
async function rebuildCurrent(): Promise<void> {
  if (richEnabled()) {
    try {
      const { tiles, page } = buildRichPage()
      const ok = await bridge.rebuildPageContainer(page)
      if (!ok) throw new Error('rebuildPageContainer returned false')
      await sendRichTiles(tiles)
      richActive = true
      return
    } catch (error) {
      console.error('Cal Watch plugin: rich calendar failed, plain fallback:', error)
      richActive = false
      // プレーン構成で作り直す（下へ続く）。
    }
  } else {
    richActive = false
  }
  const ok = await bridge.rebuildPageContainer(
    new RebuildPageContainer({
      containerTotalNum: 8,
      textObject: buildContainers(),
      menuObject: buildMenuObject(),
    })
  )
  if (!ok) {
    console.error('Cal Watch plugin: rebuildPageContainer failed')
    // リッチ構成のまま残っている場合はテキスト更新先が無いため、
    // ここでは何もしない（次の操作で作り直しを再試行する）。
    if (!richActive) await renderCurrent()
  }
}

setInterval(() => {
  const nowToday = getToday()
  if (
    nowToday.year !== today.year ||
    nowToday.month !== today.month ||
    nowToday.day !== today.day
  ) {
    const wasCurrentMonth =
      current.year === today.year && current.month === today.month
    today = nowToday
    if (wasCurrentMonth) {
      current = { year: today.year, month: today.month }
    }
    void renderCurrent()
    return
  }
  void bridge.textContainerUpgrade(
    new TextContainerUpgrade({
      containerID: ID_HEADER,
      containerName: 'header',
      content: headerText(),
    })
  )
}, 1000)

async function moveMonth(delta: number): Promise<void> {
  // ヘッダのみ表示中のスクロールは位置変更に割り当てるため、
  // ここに来るのはカレンダー表示中だけ。
  const next = shiftMonth(current, delta)
  if (next.year === current.year && next.month === current.month) {
    await renderCurrent()
    return
  }
  current = next
  await renderCurrent()
}

async function backToCurrentMonth(): Promise<void> {
  const wasHeaderOnly = headerOnly
  headerOnly = false
  current = { year: today.year, month: today.month }
  // ヘッダのみ表示から戻るときは header の位置・高さを戻すため作り直す。
  if (wasHeaderOnly) {
    await rebuildCurrent()
    return
  }
  await renderCurrent()
}

// ヘッダのみ表示中のスクロール: 表示位置を循環させる。
async function moveHeaderPosition(delta: number): Promise<void> {
  const len = HEADER_POSITIONS.length
  headerPositionIndex = (headerPositionIndex + delta + len) % len
  void saveHeaderPosition()
  phoneUi.updateHeaderPosition(headerPositionIndex)
  await rebuildCurrent()
}

// タップ: 今月以外なら今月へ戻り、今月ならヘッダのみ⇔カレンダーを切り替える。
async function onTap(): Promise<void> {
  if (current.year !== today.year || current.month !== today.month) {
    await backToCurrentMonth()
    return
  }
  headerOnly = !headerOnly
  // 入るときは前回の配置位置を復元する（保存値またはセッション内保持）。
  // header の高さ・位置が変わるため作り直す。
  await rebuildCurrent()
}

// スクロールイベントの連続発火で月が飛ばないよう、短いクールダウンを置く。
let lastScrollAt = 0
function scrollCooldownPassed(): boolean {
  const now = Date.now()
  if (now - lastScrollAt < 300) return false
  lastScrollAt = now
  return true
}

bridge.onEvenHubEvent((event) => {
  const menuItemClickEvent = event.menuItemClickEvent
  if (menuItemClickEvent) {
    if (menuItemClickEvent.itemID === MENU_ITEM_SCROLL_LOCK) {
      settings = { ...settings, scrollLocked: !settings.scrollLocked }
      void saveSettings()
      phoneUi.updateSettings(settings)
      void rebuildCurrent()
    } else if (menuItemClickEvent.itemID === MENU_ITEM_LANGUAGE) {
      settings = { ...settings, language: nextLanguage(settings.language) }
      void saveSettings()
      phoneUi.updateSettings(settings)
      void rebuildCurrent()
    } else if (menuItemClickEvent.itemID === MENU_ITEM_WEEK_START) {
      settings = { ...settings, weekStart: nextWeekStart(settings.weekStart) }
      void saveSettings()
      phoneUi.updateSettings(settings)
      void rebuildCurrent()
    } else if (menuItemClickEvent.itemID === MENU_ITEM_TEST) {
      // テスト表示の往復（0.6.39、0.6.40でウィジェット連動）。
      // 設定には保存せず、ミラーキーだけを書き換える。
      void setTestMode(!testMode)
    }
    return
  }

  const textEvent = event.textEvent
  if (textEvent) {
    // スワイプはスクロール境界イベントとして textEvent に届く。
    if (settings.scrollLocked) return
    if (!scrollCooldownPassed()) return
    switch (textEvent.eventType) {
      case OsEventTypeList.SCROLL_TOP_EVENT:
        // 上スクロール: 前月へ。ヘッダのみ表示中は表示位置を前へ。
        if (headerOnly) void moveHeaderPosition(-1)
        else void moveMonth(-1)
        break
      case OsEventTypeList.SCROLL_BOTTOM_EVENT:
        // 下スクロール: 翌月へ。ヘッダのみ表示中は表示位置を次へ。
        if (headerOnly) void moveHeaderPosition(1)
        else void moveMonth(1)
        break
    }
    return
  }

  const sysEvent = event.sysEvent
  if (!sysEvent) return

  switch (sysEvent.eventType ?? OsEventTypeList.CLICK_EVENT) {
    case OsEventTypeList.CLICK_EVENT:
      void onTap()
      break
    case OsEventTypeList.LONG_PRESS_EVENT:
      void backToCurrentMonth()
      break
    case OsEventTypeList.DOUBLE_CLICK_EVENT:
      // ルートページではシステムの終了確認ダイアログが必須（公式）。
      bridge.shutDownPageContainer(1)
      break
    default:
      // 長押し解除・ライフサイクル等はタップとして扱わない。
      break
  }
})

console.log('Cal Watch plugin initialized')
