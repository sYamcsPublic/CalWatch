// Even G2 カレンダーウィジェット用バックエンド（ベータ登録前提のサンプル）
// Node.js 標準 http モジュールのみ。外部APIには依存しない。
//
// 前提:
// - Even Hub のベータ版として登録し、ダッシュボードに置く前提の実装。
//   ローカル稼働（localhost / LAN IP）前提の仕組みは含めない。
// - ウィジェットの data endpoint はリリースパッケージでは HTTPS 必須。
//   このサーバ自体は平文HTTPで待ち受けるので、HTTPSで公開する場合は
//   ホスティング側（リバースプロキシ等）でTLS終端すること。
//   manifest.json の endpoint と
//   app.json の network whitelist は、公開先URLに合わせて差し替えること。
// - 返すのは「年月クエリ → 表示文字列」だけのステートレスな応答で、
//   個人情報は扱わない。秘密鍵やAPIキーを .ehpk に同梱しないこと。
//
// エンドポイント:
//   GET /calendar            … 今月（timeZone指定がなければAsia/Tokyo）のカレンダー
//   GET /calendar?year=2026&month=12 … 指定月のカレンダー
//   表示設定: ?api=3&appVersion=0.6.40&language=en|ja&weekStart=0|1|6&timeZone=IANA名&test=0|1
//   （未指定は既定値。timeZone はスマホのシステム設定で、「今日」と
//   時刻はその現地時間で生成する、0.6.26）
//
// 文字幅の設計（第4ラウンド、2026-12-14）:
// - 公式FAQで「自分のフォントは使えない」と明記されており、テキストは
//   固定システムフォント（サイズ20・行高28px・左上揃え）のみ。
//   画像に文字を焼く方法は、ウィジェットの画像コンテナが最大100×100px・
//   4個までで、カレンダー全体（約322×252px）をそのままは覆えない。
//   リッチ表示では200×200pxに詰めた専用キャンバスを
//   バックエンド生成する（backend/rich-widget.mjs、0.6.34で
//   一本化。年月行はプレーンテキストで画像の上に置く）。
// - カード表示（352×288）は、区切りなし全角グリッドの視認性が悪いため、
//   曜日ごとに列コンテナを分ける方式に変更した。列ピッチ46px×7列=322px、
//   左右余白15pxずつ。列の位置はコンテナ座標で固定されるため、
//   半角数字の幅のばらつきが他の列へ波及しない。セル間には
//   コンテナの余白として実質15〜23pxの空白が見える。
// - 半角数字の幅は DocsReader4EH の実測ベース文字幅
//   （cloudflare/src/hud/page-manager.ts の getCharWidth）を使う。
//   1単位=10px校正で、数字は '1' が0.75単位=7.5px、他は1.15単位=11.5px、
//   半角空白0.8単位=8px、括弧0.6単位=6px、非ASCIIは一律2.0単位=20px。
// - 今日の強調は括弧 '[12]'（幅35px、列幅46pxに収まる）。
//   列コンテナ内だけの話なので、他の列は一切ずれない。
// - 拡大表示（576×288）は従来どおり全角グリッド＋全角空白区切り
//   （1行20全角文字=400px）と '▲▲' マーカー行を維持する。
//   こちらは区切り空白が入っているため視認性の問題はない。
//   詳細は calendar-widget-font-investigation-2026-12-14.md を参照。

const http = require('http')

// ウィジェット用リッチ画像の生成（api=3で常に使う、0.6.34）。
// ESMモジュールのため動的importで読み、応答前に完了を待つ。
let renderRichWidgetTilesBase64 = null
const richWidgetReady = import('./rich-widget.mjs').then((module) => {
  renderRichWidgetTilesBase64 = module.renderRichWidgetTilesBase64
})

const PORT = process.env.PORT || 3001
const HOST = '0.0.0.0'
// タイムゾーン未指定時の既定値。スマホ側がシステム設定のタイムゾーン
// （IANA名）をウィジェット config 経由で渡すようになったため（0.6.26）、
// これは「更新後にまだ一度もアプリを開いていない」場合のフォールバック。
// それ以前は全ユーザーに日本時間が表示されていた。
const DEFAULT_TIME_ZONE = 'Asia/Tokyo'

const FULLWIDTH_SPACE = '　'

// 日付セル: 全角2文字（1桁は全角空白で右寄せ）
// 曜日セル: 全角2文字（日付の1の位の上に曜日が来る右寄せ）
// --- カード表示用: 半角数字 + 列コンテナ方式 ---
// 2026-12-16夜の実機（スマホのダッシュボードプレビュー）写真で校正した。
// 半角空白は想定の8pxではなく実測約5pxで（DocsReader4EH検証メモの
// 「実測5px」報告とも一致）、曜日と2桁日付の中心が列中心より約10px左に
// 寄り、全角空白+1桁日付だけが列中心に合っていた。そのため1桁はそのまま、
// 曜日・2桁・11・1・今日の括弧だけ左パディングを増やして列中心（46pxの
// 中央）にそろえる。数字 '1'=7.5px、他の数字=11.5px、括弧=6px、漢字=20px。
function formatDayCellHalf(day, isToday) {
  const s = String(day)
  if (isToday) {
    // 括弧強調: 2桁は半角空白2つ、1桁は3つで中心を列中央へ。
    return (day < 10 ? '   [' : '  [') + s + ']'
  }
  if (day === 1) return '     1'
  if (day < 10) return FULLWIDTH_SPACE + s
  // 0.6.19試作: 11日も他の2桁と同じ空白3個（左へ約5px）。
  // 実測では中心は合っていたが左端の空きで右寄りに見えたため、
  // 他の1x日とそろえた見た目を実機判定する。戻す可能性あり。
  return '   ' + s
}

// カード用の曜日ヘッダー: 英語曜日（Sun〜Sat）に曜日ごとの
// 左空白（WEEKDAY_PAD_SPACES、0.6.18実測校正）を付ける。
// 日本語1文字（全角20px）は空白3個（15px）で列中心へ寄せる。
function formatWeekdayCellHalf(dow, language) {
  if (language === 'ja') return '   ' + WEEKDAY_JA[dow]
  return ' '.repeat(WEEKDAY_PAD_SPACES[dow]) + WEEKDAY_EN[dow]
}

// カード用の列データを生成する。戻り値は表示位置（左から0〜6）ごとの
// 文字列7本で、各列は「曜日行 + 週6行」の7行固定（不足分は空白行）。
// 行数が一定なので、月によって上下位置がずれない。
// 週開始（weekStart: 0=日曜 / 1=月曜 / 6=土曜）で列の曜日が決まる。
function buildCardColumns(year, month, today, options) {
  const isCurrentMonth = year === today.year && month === today.month
  const daysInMonth = getDaysInMonth(year, month)
  const firstDay = getFirstDayOfWeek(year, month)
  const offset = (firstDay - options.weekStart + 7) % 7

  // weeks[週][列位置] = 日付（空白は0）
  const weeks = []
  let week = new Array(7).fill(0)
  let col = offset
  for (let day = 1; day <= daysInMonth; day++) {
    week[col] = day
    col++
    if (col === 7) {
      weeks.push(week)
      week = new Array(7).fill(0)
      col = 0
    }
  }
  if (col > 0) weeks.push(week)
  while (weeks.length < 6) weeks.push(new Array(7).fill(0))

  const columns = []
  for (let columnIndex = 0; columnIndex < 7; columnIndex++) {
    const dow = (options.weekStart + columnIndex) % 7
    const lines = [formatWeekdayCellHalf(dow, options.language)]
    for (let w = 0; w < 6; w++) {
      const day = weeks[w][columnIndex]
      lines.push(
        day === 0
          ? ' '
          : formatDayCellHalf(day, isCurrentMonth && day === today.day)
      )
    }
    columns.push(lines.join('\n'))
  }
  return columns
}

function getDaysInMonth(year, month) {
  return new Date(year, month, 0).getDate()
}

function getFirstDayOfWeek(year, month) {
  return new Date(year, month - 1, 1).getDay()
}

// 指定タイムゾーンでの「今日」を返す。バックエンドはUTC環境
// （Cloudflare Workers）で動くため、ユーザーのタイムゾーンで
// 整形しないと海外ユーザーの日付・時刻がずれる（0.6.26）。
function getToday(timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || DEFAULT_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
    const get = (type) => Number(parts.find((p) => p.type === type).value)
    return { year: get('year'), month: get('month'), day: get('day') }
  } catch (e) {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
  }
}

// 全角文字数で中央寄せするための左パディング（行幅は全角文字数で指定）
// 全角文字列を、指定px幅のコンテナ内で中央寄せする左パディング。
// 全角1文字=20pxとして、全角空白の個数を四捨五入で決める。
// カレンダーグリッドを生成する。
// separator: セル間に全角空白を入れるか（拡大表示用）
// 戻り値は週の行 + 今日マーカー行で、常に7行（不足分は空白行で埋める）。
// 行数が一定なので、月によって上下位置がずれない。

function centerHalfWidthPx(text, widthPx) {
  const textPx = [...text].reduce((a, c) => a + (c === ' ' ? 5 : 9.1), 0)
  const leftPad = Math.max(0, Math.round((widthPx - textPx) / 2 / 5))
  return ' '.repeat(leftPad) + text
}

// 年月の行専用の中央寄せ。実機で年月が少し右に寄って見えるため、
// 3画面共通で空白1個分（約5px）左へ寄せる（0.6.8）。
// 年月日曜時分の行の実幅見積もり（プラグインの dateLineWidthPx と
// 同じ文字種ごとの値）。一律9.1pxでは数字が多いこの行の実幅を
// 過小評価し、中央が約5px右へ寄っていた（2026-12-21確認、0.6.15）。
// 曜日英字は実測表。月名の英字（Jan〜Dec）とカンマは同じ実測表の
// 傾向に合わせた見積もりで、実機未確認（プラグインと同値）。
const DATE_LINE_LETTER_PX = {
  S: 11.5, M: 16, T: 10.5, W: 15, F: 9,
  J: 9.5, A: 11, O: 11, N: 11, D: 11,
  u: 11, n: 10, e: 10, d: 10, h: 11, r: 7, i: 3, a: 10, t: 8, o: 11,
  b: 9.5, c: 8, g: 10, l: 4, p: 10, v: 9, y: 10,
}

function dateLineWidthPx(text, normalizeDigits = false) {
  return [...text].reduce((a, c) => {
    if (c === ' ') return a + 5
    // 日本語曜日（日〜土）など非ASCIIは全角20px（0.6.23）。
    if (c.codePointAt(0) > 127) return a + 20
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

// 0.6.16では左パディングを空白1個分減らしてすこし左へ寄せた。
// 0.6.18: シミュレータ画像6枚のピクセル実測で文字幅を校正し
// （'1'約8px、曜日英字は実測表）、中央寄せのパディング計算では
// 数字をすべて11.5pxとして扱って、分が変わっても開始位置が
// 動かないようにした（プラグインの centerDateLine と同じ校正。
// 数字を太く見積もる分、空白1個分左寄せは相殺されるため付けない）。
function centerDateLine(text, widthPx) {
  const leftPad = Math.max(0, Math.round((widthPx - dateLineWidthPx(text, true)) / 2 / 5))
  return ' '.repeat(leftPad) + text
}

// 0.6.37: 数字一律11.5pxの正規化は「1」（実幅約8px）が多いほど
// 実幅を過大評価し中心が左へ寄っていた（2027/1/2(土)11:51で約7px左）。
// api=3では、日付部分は実幅、時刻部分は桁ごとの平均実幅で計算し、
// 開始位置固定のまま中心を合わせる（プラグインの
// dateLineCenteringWidthPx と同じ計算）。旧API（api未宣言・api=2）は
// 上の centerDateLine のまま応答を変えない。
function dateLineCenteringWidthPx(text) {
  const time = text.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (!time) return dateLineWidthPx(text)
  const prefix = text.slice(0, time.index)
  let width = dateLineWidthPx(prefix) + (time[1].length === 1 ? 11.2 : 21.1)
  width += 4 + 22.1
  if (time[3]) width += 4 + 22.1
  return width
}

function centerDateLineCurrent(text, widthPx) {
  const leftPad = Math.max(0, Math.round((widthPx - dateLineCenteringWidthPx(text)) / 2 / 5))
  return ' '.repeat(leftPad) + text
}

// 年月の行の実幅見積もり（中央寄せの再計算用、0.6.23）。
// 数字は'1'約8px・他約11.5px、'/'約7px、漢字は全角20px。
// 例: 2026/12 と 12/2026 は同じ文字の並び替えで約72.5px、
// 令和8年12月 は漢字4文字を含み約111px。
function monthLineWidthPx(text) {
  return [...text].reduce((a, c) => {
    if (c === ' ') return a + 5
    if (c.codePointAt(0) > 127) return a + 20
    if (c === '1') return a + 8
    if (c >= '0' && c <= '9') return a + 11.5
    if (c === '/') return a + 7
    if (c in DATE_LINE_LETTER_PX) return a + DATE_LINE_LETTER_PX[c]
    return a + 10.5
  }, 0)
}

// 年月の行の中央寄せ。従来（YYYY/M、baseText）の校正済み開始位置を
// 基準に、文字列幅の差の半分だけパディングを増減して中心をそろえる。
// YYYY/M のときは差が0で従来と完全に同じ位置になる。
// 例（カード幅322px）: 2026/12 は空白25個。Dec 2026 は幅が約14px
// 広いため空白24個。令和8年12月 は幅が約38.5px広いため空白21個。
function centerMonthLine(text, widthPx, baseText) {
  const base = baseText || text
  const centered = centerHalfWidthPx(base, widthPx)
  const basePad = (centered.startsWith(' ') ? centered.slice(1) : centered)
    .match(/^ */)[0].length
  const pad = Math.max(
    0,
    basePad - Math.round((monthLineWidthPx(text) - monthLineWidthPx(base)) / 10)
  )
  return ' '.repeat(pad) + text
}

// タップ時全画面（expanded）の重ね方式（0.6.11、プラグインと同様）:
// 年月日曜時分秒だけ12px上へ寄せ（headerExpanded y=6・1行）、年月は
// 0.6.8時点の位置（y=46、空白1個分左寄せ校正込み）に残すため、
// 左から4列目（ecol3）コンテナを横に広げて他の列に重ねる（layout.json:
// x=125, y=46, 幅324, 高さ224、zOrderIndexは4列目が最下層）。
// 年月のパディングは576px幅ヘッダーでの空白数から25個（125px分）
// 引いた数にし、グリフ開始位置を従来と一致させる。4列目の曜日・日付行は
// 空白28個（140px）を前置し、125+140=265で元の水曜列x位置に合わせる。
const MONTH_COLUMN_PAD_SPACES = 25
const MONTH_COLUMN_LINE_PREFIX = ' '.repeat(28)

function monthLineInWideColumn(text, baseText) {
  const base = baseText || text
  const textPx = [...base].reduce((a, c) => a + (c === ' ' ? 5 : 9.1), 0)
  const basePad =
    Math.round((576 - textPx) / 2 / 5) - 1 - MONTH_COLUMN_PAD_SPACES
  const pad = Math.max(
    0,
    basePad - Math.round((monthLineWidthPx(text) - monthLineWidthPx(base)) / 10)
  )
  return ' '.repeat(pad) + text
}

const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAY_JA = ['日', '月', '火', '水', '木', '金', '土']
const MONTH_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

// 言語設定（0.6.30、旧 Date Format を廃止）。曜日・月名・年月行・
// 日付行はすべて言語に従う。
// en: Apr 2027 / ja: 令和9年4月（従来の和暦表示を維持）
function formatMonthLine(year, month, language) {
  if (language === 'ja') return formatWarekiMonth(year, month)
  return `${MONTH_EN[month - 1]} ${year}`
}

// タップ時全画面の日付行（秒なし）。
// en: Sat, 3 Apr 2027 07:03 / ja: 2027/4/3(土)7:03
function formatDateLine(parts, language) {
  if (language === 'ja') {
    return `${parts.year}/${parts.month}/${parts.day}(${WEEKDAY_JA[parts.dow]})${parts.hour}:${pad2(parts.minute)}`
  }
  return `${WEEKDAY_EN[parts.dow]}, ${parts.day} ${MONTH_EN[parts.month - 1]} ${parts.year} ${pad2(parts.hour)}:${pad2(parts.minute)}`
}

// 和暦の元号取得（0.6.24）。「令和」固定ではなく、実行環境の
// Intl 日本暦（ICU の元号データ）から取得する。過去月でもその月の
// 元号になり、将来改元された場合は実行環境（Cloudflare Workers）の
// ICU が更新されれば追従する。年月表示は月単位なので、その月の
// 15日で判定する（例: 1989年1月は平成元年1月、2019年4月は
// 平成31年4月、2019年5月は令和元年5月）。
let warekiFormatter
function formatWarekiMonth(year, month) {
  if (warekiFormatter === undefined) {
    try {
      warekiFormatter = new Intl.DateTimeFormat('ja-JP-u-ca-japanese', {
        era: 'long',
        year: 'numeric',
        month: 'long',
        // 年月→元号の変換専用。UTC正午の15日を固定タイムゾーンで
        // 整形して同じ日付に寄せるためのもので、表示タイムゾーン
        // ではない。
        timeZone: DEFAULT_TIME_ZONE,
      })
      const probe = warekiFormatter.format(new Date(Date.UTC(2026, 11, 15, 12)))
      if (!probe.includes('年') || probe.startsWith('2026')) {
        warekiFormatter = null
      }
    } catch (e) {
      warekiFormatter = null
    }
  }
  if (warekiFormatter) {
    // UTC正午を固定タイムゾーンで整形すると同じ日付になる。
    return warekiFormatter.format(new Date(Date.UTC(year, month - 1, 15, 12)))
  }
  // Intl 日本暦が使えない環境向けのフォールバック。表示範囲
  // （1980〜2099年）で必要な元号だけを改元日で判定する。
  const midMonth = year * 10000 + month * 100 + 15
  const eras = [
    { name: '令和', start: 20190501, startYear: 2019 },
    { name: '平成', start: 19890108, startYear: 1989 },
    { name: '昭和', start: 19261225, startYear: 1926 },
  ]
  const era = eras.find((e) => midMonth >= e.start) || eras[eras.length - 1]
  const eraYear = year - era.startYear + 1
  return `${era.name}${eraYear === 1 ? '元' : eraYear}年${month}月`
}


// 旧API（api未指定・1以下・不正値）向けの旧表現（公開版0.6.29と同一）。
// バックエンドを先行デプロイしても、バージョンを宣言していない
// 公開版ユーザーの表現が勝手に変わらないための互換ロジック。
// ymd: 2026/12 / mdy: 12/2026 / wareki: 令和8年12月
function formatLegacyMonthLine(year, month, dateFormat) {
  if (dateFormat === 'mdy') return `${month}/${year}`
  if (dateFormat === 'wareki') return formatWarekiMonth(year, month)
  return `${year}/${month}`
}

function formatLegacyDateLine(parts, dateFormat) {
  const datePart =
    dateFormat === 'mdy'
      ? `${parts.month}/${parts.day}/${parts.year}`
      : `${parts.year}/${parts.month}/${parts.day}`
  const weekday = dateFormat === 'wareki' ? WEEKDAY_JA[parts.dow] : WEEKDAY_EN[parts.dow]
  return `${datePart}(${weekday})${parts.hour}:${pad2(parts.minute)}`
}

function weekdayLabel(dow, language) {
  return language === 'ja' ? WEEKDAY_JA[dow] : WEEKDAY_EN[dow]
}

// ウィジェット config（manifest.json）からクエリで渡る表示設定。
// 未指定・不正値は既定値（English・日曜始まり・Asia/Tokyo）にする。
// timeZone はスマホのシステム設定のIANA名（例: America/New_York）。
// Intl が受け付けない値は既定値へ落とす（クエリをそのまま
// timeZone に渡す前に必ずここで検証する）。
function parseTimeZone(value) {
  if (!value || value.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) {
    return DEFAULT_TIME_ZONE
  }
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value })
    return value
  } catch (e) {
    return DEFAULT_TIME_ZONE
  }
}

function parseDisplayOptions(searchParams) {
  // バージョン交渉（0.6.30、api=3は0.6.31）: 互換性契約としての
  // API版を宣言したリクエストだけ新ロジックにする。api未指定・
  // 1以下・不正値は公開版0.6.29の旧ロジック（dateFormat基準）で、
  // 応答フィールドも旧版とバイト単位で同じ。api=2（0.6.30）は
  // 言語設定の表現のみで、画像フィールド自体を返さない。api=3は
  // 0.6.34のリッチ一本化で、rich パラメータの有無・値によらず
  // 年月テキスト＋リッチ画像（rich0〜rich3）の新表現を返す
  // （rich=0 を宣言する0.6.33 Betaも同じ新表現。切替は廃止）。
  // 将来の未知のapi値（4以上）は、宣言した
  // クライアントが新しい契約を理解する前提で、既知の最新
  // （api=3）として扱う。appVersionは診断用の併送で、ロジック
  // 切替には使わない（版上げのたびに分岐を増やさないため）。
  const apiRaw = searchParams.get('api')
  const api = apiRaw !== null && /^\d+$/.test(apiRaw) ? Number(apiRaw) : 1
  const legacyDateFormatRaw = searchParams.get('dateFormat')
  const legacyDateFormat = ['ymd', 'mdy', 'wareki'].includes(legacyDateFormatRaw)
    ? legacyDateFormatRaw
    : 'ymd'
  const language = searchParams.get('language')
  const weekStart = Number(searchParams.get('weekStart'))
  return {
    api: api >= 3 ? 3 : api >= 2 ? 2 : 1,
    // リッチ画像はapi=3で常に出す（0.6.34一本化）。旧 rich
    // パラメータは値によらず無視する。api=2以下に混ざっても
    // 無視する（旧版の表示を変えない）。
    rich: api >= 3,
    appVersion: searchParams.get('appVersion') || null,
    dateFormat: legacyDateFormat,
    language:
      language === 'en' || language === 'ja'
        ? language
        : legacyDateFormat === 'wareki'
          ? 'ja'
          : 'en',
    weekStart: [0, 1, 6].includes(weekStart) ? weekStart : 0,
    timeZone: parseTimeZone(searchParams.get('timeZone')),
    // テスト表示（0.6.40）: api=3 で test=1 を宣言したリクエスト
    // だけ、今日を2027年1月22日として応答する（ウィジェットの
    // 二桁マーカー実機確認用）。宣言なし・test=0・不正値と、
    // api未宣言・api=2 では無視し、応答は従来と不変。
    test: api >= 3 && searchParams.get('test') === '1',
  }
}
// 曜日行の左空白数（0.6.18、シミュレータ画像実測で校正）。
// 曜日名の実幅がMon約37px〜Fri約19pxと大きく違うため、一律
// 空白1個ではTue/Thu/Fri/Satが列中心より左へ寄っていた。
const WEEKDAY_PAD_SPACES = [1, 1, 2, 1, 2, 3, 2]

function pad2(n) { return String(n).padStart(2, '0') }

function getNowParts(timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || DEFAULT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date())
    const get = (t) => Number(parts.find((p) => p.type === t).value)
    return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') }
  } catch (e) {
    const n = new Date()
    return { year: n.getFullYear(), month: n.getMonth() + 1, day: n.getDate(), hour: n.getHours(), minute: n.getMinutes() }
  }
}

// テスト表示（0.6.40）の仮の今日。プラグイン側 TEST_TODAY と一致。
const TEST_TODAY = { year: 2027, month: 1, day: 22 }

function generateCalendar(year, month, options) {
  const displayOptions = options || { api: 1, dateFormat: 'ymd', language: 'en', weekStart: 0 }
  // test=1 宣言時だけ年月も2027年1月に固定し、日付だけを
  // 1月22日に置き換える（時刻は実時刻のまま）。
  if (displayOptions.test) {
    year = TEST_TODAY.year
    month = TEST_TODAY.month
  }
  const today = displayOptions.test
    ? { ...TEST_TODAY }
    : getToday(displayOptions.timeZone)
  const realNow = getNowParts(displayOptions.timeZone)
  const now = displayOptions.test
    ? { ...realNow, year: today.year, month: today.month, day: today.day }
    : realNow
  const todayDow = new Date(today.year, today.month - 1, today.day).getDay()
  // 旧APIでは曜日表記も旧基準（warekiのときだけ日本語）。
  const columnOptions =
    displayOptions.api >= 2
      ? displayOptions
      : {
          ...displayOptions,
          language: displayOptions.dateFormat === 'wareki' ? 'ja' : 'en',
        }
  const columns = buildCardColumns(year, month, today, columnOptions)
  const dateLine =
    displayOptions.api >= 2
      ? formatDateLine({ ...now, dow: todayDow }, displayOptions.language)
      : formatLegacyDateLine({ ...now, dow: todayDow }, displayOptions.dateFormat)
  const baseMonthLine = `${year}/${month}`
  const monthLine =
    displayOptions.api >= 2
      ? formatMonthLine(year, month, displayOptions.language)
      : formatLegacyMonthLine(year, month, displayOptions.dateFormat)
  // 左から4列目（ecol3）は先頭行に年月、2行目以降にその列の曜日・日付。
  const ecol3 = [
    monthLineInWideColumn(monthLine, baseMonthLine),
    ...columns[3].split('\n').map((line) => MONTH_COLUMN_LINE_PREFIX + line),
  ].join('\n')
  const plain = {
    // ダッシュボードは年月のみ（年月日曜時分の行はなし）。
    // タップ時全画面は年月日曜時分1行＋水曜列先頭行の年月。
    header: centerMonthLine(monthLine, 322, baseMonthLine),
    col0: columns[0], col1: columns[1], col2: columns[2], col3: columns[3],
    col4: columns[4], col5: columns[5], col6: columns[6],
    headerExpanded:
      displayOptions.api >= 3
        ? centerDateLineCurrent(dateLine, 576)
        : centerDateLine(dateLine, 576),
    ecol0: columns[0], ecol1: columns[1], ecol2: columns[2], ecol3,
    ecol4: columns[4], ecol5: columns[5], ecol6: columns[6],
  }
  // api=2以下（公開版0.6.29・0.6.30）には画像フィールド自体を
  // 返さず、旧応答とバイト単位で同じにする。プレーン列生成
  // （buildCardColumns 等）はこの旧版互換のために現役のまま。
  if (displayOptions.api < 3) return plain
  // --- 旧プレーン表現（0.6.33以前、すぐ戻せるようコメントで残す） ---
  // 0.6.31〜0.6.33は rich 切替があり、OFF（rich未指定・0）では
  // プレーン表示のまま画像フィールド自体を返さず、公式の
  // 「Missing or invalid live image values clear the previous
  // image」で前回画像を消させていた（空文字・透明タイルは実機で
  // 覆いが残ったため）。ONでは年月も画像内に入れ、header と
  // ecol3 を空にしていた。戻す場合は下記を復活させる:
  //   if (!displayOptions.rich) return plain
  //   // ON: header: '', ecol3: ''（年月は画像内、旧WIDGET_METRICS）
  // --- ここまで旧表現 ---
  // リッチ一本化（api=3、0.6.34）: カレンダー本体（曜日＋6週）は
  // 200×200px画像タイル4枚（カード／全画面で同一bindingを共有）。
  // 年月行は画像に入れずプレーンテキストで出す（カードは header、
  // 全画面は ecol3 先頭行。言語準拠: en Apr 2027 / ja 和暦）。
  // タップ時全画面の日付行もテキストのまま。他の列テキストは空。
  // 生成は60秒間隔の取得時だけで毎秒ではない。
  const tiles = renderRichWidgetTilesBase64({
    year,
    month,
    today,
    language: displayOptions.language,
    weekStart: displayOptions.weekStart,
    weekdayLabels: [0, 1, 2, 3, 4, 5, 6].map((dow) =>
      weekdayLabel(dow, displayOptions.language)
    ),
  })
  return {
    header: plain.header,
    col0: '', col1: '', col2: '', col3: '',
    col4: '', col5: '', col6: '',
    headerExpanded: plain.headerExpanded,
    ecol0: '', ecol1: '', ecol2: '',
    ecol3: monthLineInWideColumn(monthLine, baseMonthLine),
    ecol4: '', ecol5: '', ecol6: '',
    rich0: tiles[0], rich1: tiles[1], rich2: tiles[2], rich3: tiles[3],
  }
}

function parseYearMonth(searchParams, timeZone) {
  const today = getToday(timeZone)
  const year = Number(searchParams.get('year'))
  const month = Number(searchParams.get('month'))
  return {
    year:
      Number.isInteger(year) && year >= 1980 && year <= 2099
        ? year
        : today.year,
    month:
      Number.isInteger(month) && month >= 1 && month <= 12
        ? month
        : today.month,
  }
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  // PCブラウザからの直接テスト用。Even Appのネイティブフェッチでは不要。
  // 個人情報を扱わない公開データのため全許可でよいが、将来認証等を
  // 足す場合はオリジンを絞ること。
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')

  // クエリ付きでも判定できるよう、先にURLをパースする。
  // ベースURLはプレースホルダで、パスとクエリの判定にだけ使う。
  let url
  try {
    url = new URL(req.url, 'https://api.example.com')
  } catch (e) {
    res.writeHead(400)
    res.end(JSON.stringify({ error: 'Bad request' }))
    return
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
  } else if (url.pathname === '/calendar' && req.method === 'GET') {
    const options = parseDisplayOptions(url.searchParams)
    const { year, month } = parseYearMonth(url.searchParams, options.timeZone)
    // リッチ画像生成モジュールが要るのはapi=3のときだけ
    // （0.6.34一本化。旧版互換の応答では読み込みを待たない）。
    if (options.rich) await richWidgetReady
    res.writeHead(200)
    res.end(JSON.stringify(generateCalendar(year, month, options), null, 2))
  } else {
    res.writeHead(404)
    res.end(JSON.stringify({ error: 'Not found' }))
  }
})

server.listen(PORT, HOST, () => {
  console.log('Calendar backend listening on port ' + PORT)
})
