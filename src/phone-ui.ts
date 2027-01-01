// スマホ側画面（Evenアプリ内WebViewに表示される設定画面）。
// グラス表示と同じWebViewで動くため、ここで変えた設定は
// main.ts側の状態へ即時反映し、SDK localStorageへ保存する。
// グラス側メニューで変えた設定も updatePhoneUi 経由でここへ反映する。
//
// 0.6.23（本人の希望）:
// - 「Cal Watch / Monthly calendar for Even G2」のヘッダーは置かない
//   （Evenアプリ内ブラウザの表示領域が狭いため。アプリ名はEvenアプリ側の
//   タイトルバーに出る）。
// - カレンダープレビューはグラス閲覧と同じ順序にする。
//   一行目=年月日曜時分秒、二行目=年月。表現は言語設定に従う
//   （0.6.30。en: Sat, 3 Apr 2027 07:03:08 / Apr 2027、
//   ja: 2027/4/3(土)7:03:08 / 令和9年4月）。
// - 言語設定はカレンダープレビューの直下のセクションに置く
//   （0.6.30で旧 Date Format を廃止し最上位にしたが、実機確認で
//   0.6.31にカレンダー表示の直下へ移した）。固定見出しは英語先・
//   日本語後の和英併記のままで、プレビューとグラス表示が単一言語で
//   切り替わる。
// - リッチ表示（既定OFF）の切替もここに置く。対象はプラグインと
//   ウィジェット（カード／タップ時全画面）のカレンダーで、
//   ヘッダーのみ表示はプレーンテキストのままであることを注記する。
//   プレビューもリッチ意匠（週末減光・今日の角丸四角囲み）に追随する。
//   切替はヘッダー位置より上に置く（0.6.32、実機指摘）。
// - 設定変更は上部のカレンダープレビューへ即時反映する。main.ts の
//   ハンドラが updateSettings を呼び、applySettings がプレビューを
//   作り直す（0.6.24。以前はスマホ側で変えてもプレビューが古い
//   設定のままだった）。
// - 文言は英語を先、日本語を後で和英併記する（英語圏ユーザー想定）。
// - タイムゾーン設定はこのスマホ側画面だけで変更する（0.6.27）。
//   グラス側メニューには入れない。既定値 Auto はスマホのシステム
//   設定で、代表的な地域を選ぶと世界時計として上部プレビューへ
//   即時反映する。

import {
  DEFAULT_SETTINGS,
  LANGUAGES,
  LANGUAGE_LABELS,
  TIME_ZONE_OPTIONS,
  WEEK_STARTS,
  WEEK_START_LABELS,
  formatDateExample,
  formatDateLine,
  formatMonthLine,
  getDeviceTimeZone,
  getZonedNowParts,
  resolveTimeZone,
  weekdayLabel,
  type CalWatchSettings,
  type Language,
  type WeekStart,
} from './settings'

export interface PhoneUiHandlers {
  onHeaderPositionChange: (index: number) => void
  onScrollLockChange: (locked: boolean) => void
  onLanguageChange: (language: Language) => void
  onRichCalendarChange: (richCalendar: boolean) => void
  onWeekStartChange: (weekStart: WeekStart) => void
  onTimeZoneChange: (timeZone: string) => void
}

export interface PhoneUi {
  /** bridge接続後に操作を有効化し、保存済み設定を反映する。 */
  setReady: (settings: CalWatchSettings, headerPositionIndex: number) => void
  /** グラス側メニュー等、外部で設定が変わったときに表示をそろえる。 */
  updateSettings: (settings: CalWatchSettings) => void
  updateHeaderPosition: (index: number) => void
  setStatus: (text: string) => void
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

interface PreviewParts {
  clock: HTMLElement
  title: HTMLElement
  grid: HTMLElement
}

function buildCalendarPreview(card: HTMLElement): PreviewParts {
  // グラス閲覧と同じ順序: 一行目=年月日曜時分秒、二行目=年月。
  const clock = el('p', 'phone-preview-clock')
  const title = el('p', 'phone-preview-title')
  const grid = el('div', 'phone-calendar')
  card.append(clock, title, grid)
  return { clock, title, grid }
}

function clockText(settings: CalWatchSettings): string {
  const now = getZonedNowParts(resolveTimeZone(settings))
  return formatDateLine(now, settings.language, true)
}

function renderCalendarPreview(
  parts: PreviewParts,
  settings: CalWatchSettings
): void {
  const now = getZonedNowParts(resolveTimeZone(settings))
  const year = now.year
  const month = now.month
  const today = now.day
  parts.clock.textContent = clockText(settings)
  parts.title.textContent = formatMonthLine(year, month, settings.language)

  const firstDay = new Date(year, month - 1, 1).getDay()
  const offset = (firstDay - settings.weekStart + 7) % 7
  const daysInMonth = new Date(year, month, 0).getDate()
  // リッチ表示中はプレビューもリッチ意匠に寄せる（週末減光・
  // 今日の角丸四角囲み・罫線なし、phone.css の .rich）。
  parts.grid.className = settings.richCalendar
    ? 'phone-calendar rich'
    : 'phone-calendar'
  const cells: HTMLElement[] = []
  for (let col = 0; col < 7; col++) {
    const dow = (settings.weekStart + col) % 7
    const weekend = dow === 0 || dow === 6
    cells.push(
      el(
        'div',
        weekend ? 'dow weekend' : 'dow',
        weekdayLabel(dow, settings.language)
      )
    )
  }
  for (let i = 0; i < offset; i++) cells.push(el('div', 'day', ''))
  for (let day = 1; day <= daysInMonth; day++) {
    const dow = (settings.weekStart + ((offset + day - 1) % 7)) % 7
    const weekend = dow === 0 || dow === 6
    const className =
      'day' + (day === today ? ' today' : '') + (weekend ? ' weekend' : '')
    cells.push(el('div', className, String(day)))
  }
  parts.grid.replaceChildren(...cells)
}

export function initPhoneUi(
  headerPositionLabels: readonly string[],
  handlers: PhoneUiHandlers
): PhoneUi {
  const root = document.getElementById('app')
  if (!root) {
    return {
      setReady: () => {},
      updateSettings: () => {},
      updateHeaderPosition: () => {},
      setStatus: () => {},
    }
  }

  let currentSettings: CalWatchSettings = { ...DEFAULT_SETTINGS }

  const main = el('main', 'phone-main')

  // --- Language / 言語（カレンダー表示の直下、0.6.31で移動） ---
  const languageSection = el('section', 'phone-section')
  languageSection.append(el('h2', undefined, 'Language / 言語'))
  const languageCard = el('div', 'phone-card')
  const languageLabel = el(
    'label',
    'phone-field-label',
    'Display Language / 表示言語'
  )
  languageLabel.htmlFor = 'calwatch-language'
  const languageSelect = el('select', 'phone-select')
  languageSelect.id = 'calwatch-language'
  for (const language of LANGUAGES) {
    const option = el('option', undefined, LANGUAGE_LABELS[language])
    option.value = language
    languageSelect.append(option)
  }
  languageSelect.disabled = true
  const languageExample = el('p', 'phone-note')
  languageExample.style.margin = '12px 0 0'
  languageSelect.addEventListener('change', () => {
    handlers.onLanguageChange(languageSelect.value as Language)
  })
  languageCard.append(languageLabel, languageSelect, languageExample)
  languageSection.append(languageCard)

  // --- Calendar / カレンダー ---
  const calendarSection = el('section', 'phone-section')
  calendarSection.append(el('h2', undefined, 'Calendar / カレンダー'))
  const calendarCard = el('div', 'phone-card')
  const preview = buildCalendarPreview(calendarCard)
  calendarSection.append(calendarCard)

  // --- Display Settings / 表示設定 ---
  const displaySection = el('section', 'phone-section')
  displaySection.append(el('h2', undefined, 'Display Settings / 表示設定'))
  const displayCard = el('div', 'phone-card')

  const richRow = el('div', 'phone-toggle-row')
  const richText = el(
    'div',
    'phone-toggle-text',
    'Rich Calendar (Prototype) / リッチ表示（試作）'
  )
  richText.append(
    el(
      'small',
      undefined,
      'Draws the plugin and widget calendars as images with a boxed ' +
        'today and dimmed weekends. The header-only view stays plain ' +
        'text. / プラグインとウィジェットのカレンダーを画像で描き、' +
        '今日を角丸四角で囲んで週末を暗くします。ヘッダーのみ表示は' +
        'プレーンテキストのままです。'
    )
  )
  const richToggle = el('label', 'phone-toggle')
  const richInput = el('input')
  richInput.type = 'checkbox'
  richInput.disabled = true
  richInput.setAttribute('aria-label', 'Rich Calendar')
  richInput.addEventListener('change', () => {
    handlers.onRichCalendarChange(richInput.checked)
  })
  richToggle.append(richInput, el('span', 'phone-toggle-track'))
  richRow.append(richText, richToggle)
  displayCard.append(richRow)

  displayCard.append(el('div', 'phone-divider'))

  const positionLabel = el(
    'label',
    'phone-field-label',
    'Header Position / ヘッダー位置'
  )
  positionLabel.htmlFor = 'calwatch-header-position'
  const positionSelect = el('select', 'phone-select')
  positionSelect.id = 'calwatch-header-position'
  headerPositionLabels.forEach((label, index) => {
    const option = el('option', undefined, label)
    option.value = String(index)
    positionSelect.append(option)
  })
  positionSelect.disabled = true
  positionSelect.addEventListener('change', () => {
    handlers.onHeaderPositionChange(Number(positionSelect.value))
  })

  const positionNote = el(
    'p',
    'phone-note',
    'Position of the header-only view on the glasses. ' +
      'You can also change it by scrolling on the glasses. / ' +
      'グラスでヘッダーのみ表示にしたときの位置です。' +
      'グラス側のスクロールでも変更できます。'
  )
  positionNote.style.margin = '12px 0 0'

  displayCard.append(positionLabel, positionSelect, positionNote)

  displayCard.append(el('div', 'phone-divider'))

  const weekLabel = el(
    'label',
    'phone-field-label',
    'Week Starts On / 週の始まり'
  )
  weekLabel.htmlFor = 'calwatch-week-start'
  const weekSelect = el('select', 'phone-select')
  weekSelect.id = 'calwatch-week-start'
  for (const weekStart of WEEK_STARTS) {
    const option = el('option', undefined, WEEK_START_LABELS[weekStart])
    option.value = String(weekStart)
    weekSelect.append(option)
  }
  weekSelect.disabled = true
  weekSelect.addEventListener('change', () => {
    handlers.onWeekStartChange(Number(weekSelect.value) as WeekStart)
  })
  displayCard.append(weekLabel, weekSelect)

  displayCard.append(el('div', 'phone-divider'))

  const timeZoneLabel = el(
    'label',
    'phone-field-label',
    'Time Zone / タイムゾーン'
  )
  timeZoneLabel.htmlFor = 'calwatch-time-zone'
  const timeZoneSelect = el('select', 'phone-select')
  timeZoneSelect.id = 'calwatch-time-zone'
  const deviceTimeZone = getDeviceTimeZone()
  for (const option of TIME_ZONE_OPTIONS) {
    const label =
      option.value === 'auto' && deviceTimeZone
        ? `Auto (System: ${deviceTimeZone}) / 自動（システム設定）`
        : option.label
    const optionEl = el('option', undefined, label)
    optionEl.value = option.value
    timeZoneSelect.append(optionEl)
  }
  timeZoneSelect.disabled = true
  timeZoneSelect.addEventListener('change', () => {
    handlers.onTimeZoneChange(timeZoneSelect.value)
  })
  const timeZoneNote = el(
    'p',
    'phone-note',
    'Auto follows the phone system setting. Choose a city to use ' +
      'Cal Watch as a world clock. This can only be changed on this ' +
      'phone screen, not in the glasses menu. / ' +
      '自動ではスマホのシステム設定に合わせます。都市を選ぶと世界時計' +
      'として使えます。この設定はスマホ側画面だけで変更でき、' +
      'グラス側メニューにはありません。'
  )
  timeZoneNote.style.margin = '12px 0 0'
  displayCard.append(timeZoneLabel, timeZoneSelect, timeZoneNote)
  displaySection.append(displayCard)

  // --- Controls / 操作設定 ---
  const controlSection = el('section', 'phone-section')
  controlSection.append(el('h2', undefined, 'Controls / 操作設定'))
  const controlCard = el('div', 'phone-card')

  const lockRow = el('div', 'phone-toggle-row')
  const lockText = el('div', 'phone-toggle-text', 'Scroll Lock / スクロールロック')
  lockText.append(
    el(
      'small',
      undefined,
      'While on, scrolling on the glasses does not change the month or ' +
        'the header position. / ' +
        'オンの間はグラスのスクロールで月送り・位置変更をしません。'
    )
  )
  const lockToggle = el('label', 'phone-toggle')
  const lockInput = el('input')
  lockInput.type = 'checkbox'
  lockInput.disabled = true
  lockInput.setAttribute('aria-label', 'Scroll Lock')
  lockInput.addEventListener('change', () => {
    handlers.onScrollLockChange(lockInput.checked)
  })
  lockToggle.append(lockInput, el('span', 'phone-toggle-track'))
  lockRow.append(lockText, lockToggle)
  controlCard.append(lockRow)
  controlSection.append(controlCard)

  // --- How to Use / 使い方 ---
  const helpSection = el('section', 'phone-section')
  helpSection.append(el('h2', undefined, 'How to Use / 使い方'))
  const helpCard = el('div', 'phone-card')
  const helpList = el('ul', 'phone-help')
  for (const text of [
    'Swipe up: previous month (in header-only view, previous position) / ' +
      'スワイプ上：前月へ（ヘッダーのみ表示中は位置を前へ）',
    'Swipe down: next month (in header-only view, next position) / ' +
      'スワイプ下：翌月へ（ヘッダーのみ表示中は位置を次へ）',
    'Tap: back to this month, or switch header-only view / ' +
      'タップ：今月へ戻る／ヘッダーのみ表示と切り替え',
    'Tap + long press: menu (Scroll Lock, Language, Week Starts On, ' +
      'Rich Calendar) / タップ＋長押し：メニュー（スクロール固定、言語、' +
      '週開始、リッチ表示）',
    'Double tap: exit confirmation / ダブルタップ：終了確認',
  ]) {
    helpList.append(el('li', undefined, text))
  }
  helpCard.append(helpList)
  helpSection.append(helpCard)

  const status = el('p', 'phone-status', 'Connecting… / 接続中…')

  // 最下段の注意書き（0.6.25）。ウィジェットはEvenアプリが
  // 最大60秒間隔で再取得するため、設定変更の反映に時間がかかる。
  const footnote = el(
    'p',
    'phone-footnote',
    'Note: Changes may take up to 60 seconds to appear on the widget. / ' +
      '注意：ウィジェットへの反映には最大60秒ほどかかる場合があります。'
  )

  // 言語設定はカレンダー表示の直下（0.6.31、実機確認での是正）。
  main.append(
    calendarSection,
    languageSection,
    displaySection,
    controlSection,
    helpSection,
    status,
    footnote
  )
  root.replaceChildren(main)

  const updateLanguageExample = (language: Language) => {
    // 表示例は日付行と年月行を分けて出す。ウィジェットカードが
    // 年月行だけであることも添える。
    const zoned = getZonedNowParts(resolveTimeZone(currentSettings))
    const example = formatDateExample(zoned, language)
    languageExample.textContent =
      `Example: date line ${example.dateLine}, ` +
      `month line ${example.monthLine}. ` +
      'The widget card shows the month line only. / ' +
      `例：日付行 ${example.dateLine}、年月行 ${example.monthLine}。` +
      'ウィジェットカードは年月行のみ表示します。'
  }
  updateLanguageExample(DEFAULT_SETTINGS.language)

  renderCalendarPreview(preview, currentSettings)
  const zonedDayKey = () => {
    const zoned = getZonedNowParts(resolveTimeZone(currentSettings))
    return zoned.year * 10000 + zoned.month * 100 + zoned.day
  }
  let lastRenderedDay = zonedDayKey()
  window.setInterval(() => {
    // 時計は毎秒、カレンダー本体は日が変わったときだけ作り直す。
    // 日付の判定は選択中タイムゾーンの現地日付で行う。
    const dayKey = zonedDayKey()
    if (dayKey !== lastRenderedDay) {
      lastRenderedDay = dayKey
      renderCalendarPreview(preview, currentSettings)
      updateLanguageExample(currentSettings.language)
      return
    }
    preview.clock.textContent = clockText(currentSettings)
  }, 1000)

  const applySettings = (settings: CalWatchSettings) => {
    currentSettings = settings
    lockInput.checked = settings.scrollLocked
    richInput.checked = settings.richCalendar
    languageSelect.value = settings.language
    weekSelect.value = String(settings.weekStart)
    timeZoneSelect.value = settings.timeZone
    updateLanguageExample(settings.language)
    renderCalendarPreview(preview, settings)
  }

  return {
    setReady(settings, headerPositionIndex) {
      applySettings(settings)
      positionSelect.value = String(headerPositionIndex)
      positionSelect.disabled = false
      languageSelect.disabled = false
      richInput.disabled = false
      weekSelect.disabled = false
      timeZoneSelect.disabled = false
      lockInput.disabled = false
      status.textContent = ''
    },
    updateSettings: applySettings,
    updateHeaderPosition(index) {
      positionSelect.value = String(index)
    },
    setStatus(text) {
      status.textContent = text
    },
  }
}
