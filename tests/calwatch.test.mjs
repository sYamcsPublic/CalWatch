// Cal Watch regression tests (node --test). No test framework dependency:
// settings.ts / rich-calendar.ts are imported directly (Node type
// stripping), the backend Worker is called through its fetch handler,
// and backend/server.cjs is spawned once for parity.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  DEFAULT_SETTINGS,
  MONTH_EN,
  TEST_TODAY,
  TEST_TODAY_DOW,
  WEEKDAY_EN,
  WEEKDAY_JA,
  centerDateLine,
  dateLineWidthPx,
  formatDateExample,
  formatDateLine,
  formatMonthLine,
  menuItemLabels,
  monthLineWidthPx,
  parseSettings,
  serializeSettings,
  weekdayLabel,
} from '../src/settings.ts'
import {
  RICH_CANVAS,
  RICH_WIDGET_CANVAS,
  encodeGrayscalePng,
  renderRichCalendarFramebuffer,
  renderRichCalendarTiles,
  renderRichWidgetFramebuffer,
  renderRichWidgetTiles,
} from '../src/rich-calendar.ts'
import { RICH_FONT_ATLAS } from '../src/rich-font-atlas-data.ts'
import { RICH_FONT_ATLAS as RICH_FONT_ATLAS_LIGHT } from '../src/rich-font-atlas-light-data.ts'
import {
  RICH_WEEKEND_INTENSITY,
  renderRichWidgetTilePngs as backendRichTilePngs,
} from '../backend/rich-widget.mjs'
import worker from '../backend/worker.js'

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const readText = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

const APR_3_2027 = {
  year: 2027, month: 4, day: 3, dow: 6, hour: 7, minute: 3, second: 8,
}

test('language setting; rich always on, phone sections reordered', () => {
  assert.equal(DEFAULT_SETTINGS.language, 'en')
  // Rich toggle removed in 0.6.34: no setting field, no phone row,
  // no glasses menu item.
  assert.ok(!('richCalendar' in DEFAULT_SETTINGS))
  const phone = readText('../src/phone-ui.ts')
  assert.ok(!phone.includes('richRow'))
  assert.ok(!phone.includes('onRichCalendarChange'))
  // Phone sections below the calendar preview: Controls, Display,
  // Language (0.6.34 order; supersedes the 0.6.31 language-directly-
  // below-preview placement).
  const appendOrder = phone.slice(phone.indexOf('main.append('))
  const order = ['calendarSection', 'controlSection', 'displaySection', 'languageSection', 'helpSection']
  for (let i = 0; i + 1 < order.length; i++) {
    assert.ok(appendOrder.indexOf(order[i]) > -1, order[i])
    assert.ok(
      appendOrder.indexOf(order[i]) < appendOrder.indexOf(order[i + 1]),
      `${order[i]} before ${order[i + 1]}`
    )
  }
  // Glasses menu order: Scroll Lock, Week Starts On, Language.
  const main = readText('../src/main.ts')
  const menu = main.slice(main.indexOf('function buildMenuObject'), main.indexOf('// ヘッダのみ表示の配置位置は保存し'))
  assert.ok(menu.indexOf('labels.scrollLock') < menu.indexOf('labels.weekStart'))
  assert.ok(menu.indexOf('labels.weekStart') < menu.indexOf('labels.language'))
  // Test item (0.6.39) is commented out since 0.6.41: it must not
  // appear as an active menu item, but the commented code and the
  // test logic stay for future re-enabling.
  const activeMenu = menu
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')
  assert.ok(!activeMenu.includes('labels.test'))
  assert.ok(!activeMenu.includes('MENU_ITEM_TEST'))
  assert.ok(menu.includes('//   itemName: labels.test,'))
  assert.ok(main.includes('MENU_ITEM_TEST = 5'))
  assert.ok(main.includes('setTestMode(!testMode)'))
  assert.ok(!main.includes('MENU_ITEM_RICH_CALENDAR = 4') || main.includes('旧 MENU_ITEM_RICH_CALENDAR'))
  assert.ok(!menu.includes('rich'))
  // No user-visible Date Format setting remains.
  for (const source of [phone, readText('../src/main.ts')]) {
    assert.ok(!source.includes("'Date Format"))
    assert.ok(!source.includes('onDateFormatChange'))
  }
})

test('old dateFormat values migrate and never break parsing', () => {
  assert.equal(parseSettings('{"dateFormat":"wareki"}').language, 'ja')
  assert.equal(parseSettings('{"dateFormat":"ymd"}').language, 'en')
  assert.equal(parseSettings('{"dateFormat":"mdy"}').language, 'en')
  // Saved language wins over the legacy value.
  assert.equal(
    parseSettings('{"language":"ja","dateFormat":"ymd"}').language,
    'ja'
  )
  // Broken / unknown values fall back to defaults.
  assert.deepEqual(parseSettings('not json'), DEFAULT_SETTINGS)
  assert.deepEqual(parseSettings(''), DEFAULT_SETTINGS)
  assert.equal(parseSettings('{"language":"fr"}').language, 'en')
  // Legacy richCalendar (toggle removed in 0.6.34) is ignored and
  // never breaks parsing, whatever its value.
  for (const raw of ['{"richCalendar":true}', '{"richCalendar":false}', '{"richCalendar":"yes"}']) {
    const parsed = parseSettings(raw)
    assert.ok(!('richCalendar' in parsed), raw)
    assert.equal(parsed.language, 'en')
  }
  assert.equal(
    parseSettings('{"language":"ja","richCalendar":false,"weekStart":1}').weekStart,
    1
  )
  // Serializing drops the legacy fields.
  const saved = serializeSettings({ ...DEFAULT_SETTINGS, language: 'ja' })
  assert.ok(!saved.includes('dateFormat'))
  assert.ok(!saved.includes('richCalendar'))
  assert.equal(parseSettings(saved).language, 'ja')
})

test('English and Japanese date/month expressions', () => {
  assert.equal(formatDateLine(APR_3_2027, 'en', true), 'Sat, 3 Apr 2027 07:03:08')
  assert.equal(formatDateLine(APR_3_2027, 'en', false), 'Sat, 3 Apr 2027 07:03')
  assert.equal(formatMonthLine(2027, 4, 'en'), 'Apr 2027')
  // Japanese keeps the previous Wareki expression.
  assert.equal(formatDateLine(APR_3_2027, 'ja', true), '2027/4/3(土)7:03:08')
  assert.equal(formatDateLine(APR_3_2027, 'ja', false), '2027/4/3(土)7:03')
  assert.equal(formatMonthLine(2027, 4, 'ja'), '令和9年4月')
  assert.equal(formatMonthLine(2019, 4, 'ja'), '平成31年4月')
  assert.equal(formatMonthLine(2019, 5, 'ja'), '令和元年5月')
  // Every month/weekday name in both languages.
  assert.deepEqual(MONTH_EN, [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ])
  for (let month = 1; month <= 12; month++) {
    assert.equal(formatMonthLine(2027, month, 'en'), `${MONTH_EN[month - 1]} 2027`)
  }
  for (let dow = 0; dow < 7; dow++) {
    assert.equal(weekdayLabel(dow, 'en'), WEEKDAY_EN[dow])
    assert.equal(weekdayLabel(dow, 'ja'), WEEKDAY_JA[dow])
  }
  assert.deepEqual(formatDateExample(APR_3_2027, 'en'), {
    dateLine: 'Sat, 3 Apr 2027 07:03',
    monthLine: 'Apr 2027',
  })
})

test('glasses menu labels follow the language and fit 32 bytes', () => {
  const en = menuItemLabels({ ...DEFAULT_SETTINGS, language: 'en' })
  assert.equal(en.scrollLock, 'Lock Scroll')
  assert.equal(en.language, 'Language: 日本語')
  assert.equal(en.weekStart, 'Week: Mon')
  assert.equal(en.test, 'Test: Jan 22')
  assert.equal(
    menuItemLabels({ ...DEFAULT_SETTINGS, language: 'en' }, true).test,
    'Test: Back to today'
  )
  assert.ok(!('richCalendar' in en))
  const ja = menuItemLabels({
    ...DEFAULT_SETTINGS,
    language: 'ja',
    scrollLocked: true,
    weekStart: 1,
  })
  assert.equal(ja.scrollLock, 'スクロール解除')
  assert.equal(ja.language, '言語：English')
  assert.equal(ja.weekStart, '週開始：土曜')
  assert.equal(ja.test, 'テスト：1月22日')
  assert.equal(
    menuItemLabels({ ...DEFAULT_SETTINGS, language: 'ja' }, true).test,
    'テスト：今日に戻す'
  )
  assert.ok(!('richCalendar' in ja))
  for (const settings of [
    { ...DEFAULT_SETTINGS, language: 'en' },
    { ...DEFAULT_SETTINGS, language: 'ja' },
    { ...DEFAULT_SETTINGS, language: 'ja', scrollLocked: true, weekStart: 6 },
  ]) {
    for (const label of [
      ...Object.values(menuItemLabels(settings)),
      ...Object.values(menuItemLabels(settings, true)),
    ]) {
      assert.ok(
        new TextEncoder().encode(label).length <= 32,
        `${label} exceeds 32 bytes`
      )
    }
  }
})

test('centered date line padding is constant across the clock cycle', () => {
  // Per-second updates must not move the start position: the time
  // part is costed at its per-digit average width (0.6.37), so the
  // pad depends only on the date and the hour digit count.
  for (const language of ['en', 'ja']) {
    const pads = new Set()
    for (let hour = 0; hour < 24; hour++) {
      for (const minute of [0, 1, 11, 59]) {
        for (const second of [0, 1, 11, 59]) {
          const line = formatDateLine(
            { ...APR_3_2027, hour, minute, second },
            language,
            true
          )
          const centered = centerDateLine(line, 576)
          pads.add(centered.length - centered.trimStart().length)
        }
      }
    }
    // Japanese keeps the unpadded hour, so 0-9 and 10-23 differ by one
    // space step; English zero-pads the hour and never moves.
    assert.equal(pads.size, language === 'en' ? 1 : 2, `${language}: ${[...pads]}`)
  }
  // Widest realistic English line still fits the 576px header with the
  // estimated width, and its estimated center is within one space step.
  const widest = 'Wed, 28 Dec 2027 23:59:59'
  const centered = centerDateLine(widest, 576)
  const pad = centered.length - centered.trimStart().length
  const centerError = Math.abs(pad * 5 + dateLineWidthPx(widest) / 2 - 288)
  assert.ok(centerError <= 5, `center error ${centerError}px`)
  assert.ok(pad * 5 + dateLineWidthPx(widest) < 576)
  // 0.6.37 regression: costing every digit at 11.5px overestimated
  // lines full of narrow '1' glyphs and shifted the center left
  // (2027/1/2(土)11:51 sat about 7px left of center). The date part
  // is now costed at actual width and the time part at its average,
  // so that line centers within one space step, and the mean center
  // offset over a full day stays within about 2px on every surface.
  const photoLine = '2027/1/2(土)11:51'
  const photoPad =
    centerDateLine(photoLine, 576).length - photoLine.length
  assert.equal(photoPad, 42)
  assert.ok(
    Math.abs(photoPad * 5 + dateLineWidthPx(photoLine) / 2 - 288) <= 2.5
  )
  for (const [language, withSeconds] of [
    ['ja', false],
    ['en', false],
    ['ja', true],
    ['en', true],
  ]) {
    let offsetSum = 0
    let count = 0
    for (let hour = 0; hour < 24; hour++) {
      for (let minute = 0; minute < 60; minute += 7) {
        for (let second = 0; second < 60; second += 11) {
          const line = formatDateLine(
            { year: 2027, month: 1, day: 2, dow: 6, hour, minute, second },
            language,
            withSeconds
          )
          const linePad = centerDateLine(line, 576).length - line.length
          offsetSum += linePad * 5 + dateLineWidthPx(line) / 2 - 288
          count++
        }
      }
    }
    assert.ok(
      Math.abs(offsetSum / count) <= 2,
      `${language} seconds=${withSeconds} mean offset ${offsetSum / count}px`
    )
  }
})

test('month line widths: English month names vs Wareki', () => {
  // Reference YYYY/M the centering calibration is anchored to.
  assert.ok(monthLineWidthPx('Dec 2026') > monthLineWidthPx('2026/12'))
  assert.ok(monthLineWidthPx('令和8年12月') > monthLineWidthPx('Dec 2026'))
  for (let month = 1; month <= 12; month++) {
    const width = monthLineWidthPx(formatMonthLine(2027, month, 'en'))
    assert.ok(width > 50 && width < 110, `month ${month} width ${width}`)
  }
})

async function fetchCalendar(query) {
  const response = await worker.fetch(
    new Request(`https://example.invalid/calendar?${query}`)
  )
  assert.equal(response.status, 200)
  const text = await response.text()
  return { data: JSON.parse(text), bytes: new TextEncoder().encode(text).length }
}

test('backend version negotiation: undeclared requests keep 0.6.29 expressions', async () => {
  // No api declaration (public 0.6.29 widget): legacy dateFormat logic,
  // byte-for-byte the old expressions including centering padding.
  const ymd = await fetchCalendar('year=2026&month=12&dateFormat=ymd&timeZone=Asia/Tokyo')
  assert.equal(ymd.data.header, '                         2026/12')
  assert.match(ymd.data.headerExpanded.trim(), /^\d{4}\/\d+\/\d+\((Sun|Mon|Tue|Wed|Thu|Fri|Sat)\)\d+:\d{2}$/)
  assert.ok(ymd.data.col0.startsWith(' Sun'))
  const mdy = await fetchCalendar('year=2026&month=12&dateFormat=mdy&timeZone=Asia/Tokyo')
  assert.equal(mdy.data.header.trim(), '12/2026')
  assert.match(mdy.data.headerExpanded.trim(), /^\d+\/\d+\/\d{4}\((Sun|Mon|Tue|Wed|Thu|Fri|Sat)\)\d+:\d{2}$/)
  const wareki = await fetchCalendar('year=2026&month=12&dateFormat=wareki&timeZone=Asia/Tokyo')
  assert.equal(wareki.data.header.trim(), '令和8年12月')
  assert.match(wareki.data.headerExpanded.trim(), /^\d{4}\/\d+\/\d+\([日月火水木金土]\)\d+:\d{2}$/)
  assert.ok(wareki.data.col0.startsWith('   日'))
  // No parameters at all, api=1, and invalid api all stay legacy.
  for (const query of [
    'year=2026&month=12&timeZone=Asia/Tokyo',
    'year=2026&month=12&api=1&dateFormat=mdy&timeZone=Asia/Tokyo',
    'year=2026&month=12&api=abc&dateFormat=mdy&timeZone=Asia/Tokyo',
    'year=2026&month=12&api=0&dateFormat=mdy&timeZone=Asia/Tokyo',
  ]) {
    const { data } = await fetchCalendar(query)
    assert.match(data.header.trim(), /^(2026\/12|12\/2026)$/, query)
  }
  // Even if a stray language parameter arrives without api, the old
  // expression wins: nothing changes without a declaration.
  const stray = await fetchCalendar('year=2026&month=12&language=en&dateFormat=ymd&timeZone=Asia/Tokyo')
  assert.equal(stray.data.header.trim(), '2026/12')
  // Legacy responses carry exactly the 0.6.29 fields, no rich fields,
  // even if rich=1 is mixed in without an api declaration.
  const legacyKeys = [
    'header', 'col0', 'col1', 'col2', 'col3', 'col4', 'col5', 'col6',
    'headerExpanded',
    'ecol0', 'ecol1', 'ecol2', 'ecol3', 'ecol4', 'ecol5', 'ecol6',
  ]
  assert.deepEqual(Object.keys(ymd.data), legacyKeys)
  const strayRichLegacy = await fetchCalendar('year=2026&month=12&rich=1&timeZone=Asia/Tokyo')
  assert.deepEqual(Object.keys(strayRichLegacy.data), legacyKeys)
})

test('backend version negotiation: api=2 declares the new expressions', async () => {
  const en = await fetchCalendar('year=2026&month=12&api=2&appVersion=0.6.30&language=en&timeZone=Asia/Tokyo')
  assert.equal(en.data.header.trim(), 'Dec 2026')
  assert.match(en.data.headerExpanded.trim(), /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), \d+ (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}$/)
  assert.ok(en.data.col0.startsWith(' Sun'))
  const ja = await fetchCalendar('year=2026&month=12&api=2&appVersion=0.6.30&language=ja&timeZone=Asia/Tokyo')
  assert.equal(ja.data.header.trim(), '令和8年12月')
  assert.match(ja.data.headerExpanded.trim(), /^\d{4}\/\d+\/\d+\([日月火水木金土]\)\d+:\d{2}$/)
  assert.ok(ja.data.col0.startsWith('   日'))
  // api=2 keeps the pre-0.6.37 centering pad byte-for-byte (digits
  // costed uniformly at 11.5px); only api=3 gets the recentered pad.
  for (const data of [en.data, ja.data]) {
    const line = data.headerExpanded.trim()
    const legacyPad = Math.round((576 - dateLineWidthPx(line, true)) / 10)
    assert.equal(data.headerExpanded.length - line.length, legacyPad)
  }
  // api=2 never receives image fields, even with a stray rich=1.
  assert.ok(!('rich0' in en.data))
  const strayRich = await fetchCalendar('year=2026&month=12&api=2&language=en&rich=1&timeZone=Asia/Tokyo')
  assert.ok(!('rich0' in strayRich.data))
  assert.equal(strayRich.data.header.trim(), 'Dec 2026')
  // Unknown future api values clamp to the newest known contract (api=3).
  const future = await fetchCalendar('year=2026&month=12&api=99&language=en&timeZone=Asia/Tokyo')
  assert.equal(future.data.header.trim(), 'Dec 2026')
  // Clamped to api=3: the 0.6.34 rich-always expression (month
  // text plus image tiles), rich parameter or not.
  assert.ok('rich0' in future.data)
  assert.equal(future.data.ecol3.trim(), 'Dec 2026')
  // Invalid values fall back safely, never error.
  const invalid = await fetchCalendar('api=2&language=fr&weekStart=9&timeZone=Nope')
  assert.match(invalid.data.header.trim(), /^[A-Z][a-z]{2} \d{4}$/)
})

test('widget response size: api=3 rich-always under 256KB, month as text', async () => {
  // api=3 always returns the image tiles (0.6.34 unification),
  // whatever the legacy rich parameter says. Measured Dec 2026:
  // 54,669 bytes English, 54,676 Japanese (four 10,168-byte tiles,
  // 54,240 base64 characters, plus the month text fields).
  for (const [language, month] of [['en', 'Dec 2026'], ['ja', '令和8年12月']]) {
    for (const richParam of ['', '&rich=0', '&rich=1', '&rich=yes']) {
      const { data, bytes } = await fetchCalendar(
        `year=2026&month=12&api=3&appVersion=0.6.41&language=${language}${richParam}&timeZone=Asia/Tokyo`
      )
      assert.ok(bytes < 256 * 1024, `${language}${richParam} response ${bytes} bytes`)
      assert.ok(
        bytes > 50000 && bytes < 60000,
        `${language}${richParam} response ${bytes} bytes, expected about 54.7KB`
      )
      // Month line is plain text above the image: card header and
      // expanded ecol3 first line, language-conformant.
      assert.equal(data.header.trim(), month)
      assert.equal(data.ecol3.trim(), month)
      assert.ok(!data.ecol3.includes('\n'))
      // Calendar columns are emptied; expanded date line stays text.
      assert.equal(data.col0, '')
      assert.equal(data.ecol0, '')
      for (let i = 0; i < 4; i++) {
        const png = Buffer.from(data[`rich${i}`], 'base64')
        assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
        const view = new DataView(png.buffer, png.byteOffset)
        assert.equal(view.getUint32(16), 100)
        assert.equal(view.getUint32(20), 100)
      }
    }
  }
  const en = await fetchCalendar(
    'year=2026&month=12&api=3&language=en&timeZone=Asia/Tokyo'
  )
  assert.match(en.data.headerExpanded.trim(), /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), \d+ (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}$/)
  const ja = await fetchCalendar(
    'year=2027&month=4&api=3&language=ja&timeZone=Asia/Tokyo'
  )
  assert.equal(ja.data.header.trim(), '令和9年4月')
  assert.equal(ja.data.ecol3.trim(), '令和9年4月')
  // api=3 expanded header uses the 0.6.37 recentered pad, identical
  // to the plugin calculation for the same line.
  for (const data of [en.data, ja.data]) {
    const line = data.headerExpanded.trim()
    assert.equal(
      data.headerExpanded.length - line.length,
      centerDateLine(line, 576).length - line.length
    )
  }
})

test('local backend server returns the same language data', async () => {
  const port = 31987
  const child = spawn('node', ['backend/server.cjs'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore',
  })
  try {
    let data
    for (let attempt = 0; attempt < 50 && !data; attempt++) {
      try {
        const response = await fetch(
          `http://127.0.0.1:${port}/calendar?year=2027&month=4&api=2&language=ja&timeZone=Asia/Tokyo`
        )
        data = await response.json()
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
    }
    assert.equal(data.header.trim(), '令和9年4月')
    // The local server generates the same rich widget image.
    const richResponse = await fetch(
      `http://127.0.0.1:${port}/calendar?year=2027&month=4&api=3&language=ja&timeZone=Asia/Tokyo`
    )
    const richData = await richResponse.json()
    assert.equal(richData.header.trim(), '令和9年4月')
    assert.equal(richData.ecol3.trim(), '令和9年4月')
    assert.equal(Buffer.from(richData.rich0, 'base64').length, 10168)
  } finally {
    child.kill()
  }
})

test('rich calendar tiles fit plugin image limits and decode as PNG', () => {
  const tiles = renderRichCalendarTiles({
    year: 2027, month: 4,
    today: { year: 2027, month: 4, day: 3 },
    language: 'en', weekStart: 0,
  })
  assert.equal(tiles.length, 4)
  let total = 0
  for (const tile of tiles) {
    // Plugin image containers: at most 288x144, at most 4 per view.
    assert.ok(tile.width <= 288 && tile.height <= 144)
    assert.equal(tile.width, RICH_CANVAS.tileWidth)
    assert.equal(tile.height, RICH_CANVAS.tileHeight)
    assert.ok(tile.containerName.length <= 15)
    // PNG signature + IHDR dimensions + chunk CRCs.
    assert.deepEqual(
      [...tile.png.subarray(0, 8)],
      [137, 80, 78, 71, 13, 10, 26, 10]
    )
    const view = new DataView(tile.png.buffer, tile.png.byteOffset)
    assert.equal(view.getUint32(16), tile.width)
    assert.equal(view.getUint32(20), tile.height)
    total += tile.png.length
  }
  // Stored-DEFLATE PNGs: measured 18,212 bytes per tile, 72,848 total.
  // Sent only on month/setting/day changes, never per second.
  assert.equal(total, 72848)
  // The widget cannot cover the 322x224 plugin grid (4 tiles of
  // 100x100 reach only 200x200), so 0.6.31 draws a dedicated
  // 200x200 widget canvas instead (see README).
  assert.ok(2 * 100 < RICH_CANVAS.width)
  assert.equal(RICH_WIDGET_CANVAS.width, 200)
  assert.equal(RICH_WIDGET_CANVAS.height, 200)
  const widgetTiles = renderRichWidgetTiles({
    year: 2027, month: 4,
    today: { year: 2027, month: 4, day: 3 },
    language: 'en', weekStart: 0,
  })
  assert.equal(widgetTiles.length, 4)
  let widgetTotal = 0
  for (const [index, tile] of widgetTiles.entries()) {
    // Widget image containers: at most 100x100, at most 4 per view.
    assert.equal(tile.width, 100)
    assert.equal(tile.height, 100)
    assert.equal(tile.containerName, `rich${index}`)
    assert.equal(tile.containerID, 9 + index)
    widgetTotal += tile.png.length
  }
  // Stored-DEFLATE: 10,168 bytes per tile, 40,672 for all four
  // (54,240 base64 characters in the response, shared by both views).
  assert.equal(widgetTotal, 40672)
  // Backend generation is byte-identical to the src renderer.
  const backendTiles = backendRichTilePngs({
    year: 2027, month: 4,
    today: { year: 2027, month: 4, day: 3 },
    language: 'en', weekStart: 0,
    weekdayLabels: WEEKDAY_EN,
  })
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(backendTiles[i], widgetTiles[i].png)
  }
})

test('rich framebuffer: rounded-rect today in cell, no rules, dimmed weekends', () => {
  const input = {
    year: 2027, month: 4,
    today: { year: 2027, month: 4, day: 3 },
    weekStart: 0,
  }
  const en = renderRichCalendarFramebuffer({ ...input, language: 'en' })
  const ja = renderRichCalendarFramebuffer({ ...input, language: 'ja' })
  assert.equal(en.length, RICH_CANVAS.width * RICH_CANVAS.height)
  assert.notDeepEqual(en, ja)
  // Today (Sat 3 Apr, column 6, row 0) is boxed by a rounded-
  // rectangle outline inside its 46x28 cell (0.6.32; the wide
  // ellipse looked odd on device). Plugin box is 36x22, corner
  // radius 5 (0.6.33, with the smaller 20px digits): the edges
  // are bright, the corners are rounded away, the interior is
  // not filled, and no ink crosses the cell boundary.
  const cellX = 6 * 46
  const cellY = 56
  const ringLeft = en[(cellY + 14) * RICH_CANVAS.width + (cellX + 5)]
  assert.ok(ringLeft > 150, `box left edge ink ${ringLeft}`)
  const ringTop = en[(cellY + 3) * RICH_CANVAS.width + (cellX + 23)]
  assert.ok(ringTop > 150, `box top edge ink ${ringTop}`)
  // Corner pixel of the cell stays black (rounded, not square, and
  // not an ellipse touching the cell middle rows only).
  assert.equal(en[(cellY + 3) * RICH_CANVAS.width + (cellX + 5)], 0)
  // Interior is not filled: a point inside the frame left of the
  // digit stays black (the digit itself now covers the cell
  // center row after the 0.6.40 baseline shift).
  assert.equal(en[(cellY + 14) * RICH_CANVAS.width + (cellX + 10)], 0)
  // No rules: the old weekday rule row (y=58) and column rules are
  // gone; a point on the old rule away from glyphs stays black.
  assert.equal(en[58 * RICH_CANVAS.width + 10], 0)
  assert.equal(en[100 * RICH_CANVAS.width + 46], 0)
  // Widget canvas: rounded rect also stays inside its ~28.6x27 cell
  // (0.6.34 metrics: month line moved to plain text, weekday
  // baseline 22, first row top 35, row height 27, day digits 20px)
  // and there are no rules there either. No month ink in the image:
  // the top strip above the weekday row stays black.
  const widget = renderRichWidgetFramebuffer({ ...input, language: 'en' })
  assert.equal(widget.length, 200 * 200)
  assert.ok(widget.subarray(0, 200 * 5).every((v) => v === 0))
  const widgetRing = widget[(35 + 13) * 200 + Math.round(6 * (200 / 7) + 1)]
  assert.ok(widgetRing > 100, `widget box edge ink ${widgetRing}`)
  // Thinner font: both plugin and widget use the Light atlas since
  // 0.6.34 (widget was Regular in 0.6.31-0.6.33; the Regular atlas
  // files stay for revert). Pin the digit glyph boxes and script.
  assert.equal(RICH_FONT_ATLAS['0'].w, 35)
  assert.equal(RICH_FONT_ATLAS_LIGHT['0'].w, 34)
  const atlasScript = readText('../scripts/generate-rich-font-atlas.py')
  assert.ok(atlasScript.includes('NotoSans-Regular.ttf'))
  assert.ok(atlasScript.includes('NotoSans-Light.ttf'))
  assert.ok(!atlasScript.includes('NotoSans-SemiBold.ttf'))
  const atlasData = readText('../src/rich-font-atlas-data.ts')
  assert.ok(atlasData.includes('Noto Sans Regular'))
  const lightAtlasData = readText('../src/rich-font-atlas-light-data.ts')
  assert.ok(lightAtlasData.includes('Noto Sans Light'))
  // Metrics pinned in the source: plugin day 20px, month 22px,
  // weekday 17px (0.6.33); widget day 20px, weekday baseline 22,
  // first row top 35, row height 27 (0.6.34), Light atlas both.
  const richSource = readText('../src/rich-calendar.ts')
  assert.equal(richSource.split('atlas: RICH_FONT_ATLAS_LIGHT').length - 1, 2)
  assert.ok(richSource.includes('monthFontPx: 22'))
  assert.ok(richSource.includes('weekdayFontPx: 17'))
  assert.ok(richSource.includes('weekdayBaselineY: 22'))
  assert.ok(richSource.includes('firstRowTop: 35'))
  assert.ok(richSource.includes('rowHeight: 27'))
  const backendRich = readText('../backend/rich-widget.mjs')
  assert.ok(backendRich.includes("from './rich-font-atlas-light-data.mjs'"))
  assert.ok(backendRich.includes('rowHeight: 27'))
  // Weekend ink is dimmer than weekday ink but still visible.
  const maxInColumn = (fb, columnIndex) => {
    let max = 0
    for (let y = 60; y < 84; y++) {
      for (let x = columnIndex * 46; x < (columnIndex + 1) * 46; x++) {
        max = Math.max(max, fb[y * RICH_CANVAS.width + x])
      }
    }
    return max
  }
  // Row 1 (4-10 Apr): Sunday column 0 dimmed, Monday column 1 full.
  const rowMax = (fb, columnIndex) => {
    let max = 0
    for (let y = 84; y < 112; y++) {
      for (let x = columnIndex * 46; x < (columnIndex + 1) * 46; x++) {
        max = Math.max(max, fb[y * RICH_CANVAS.width + x])
      }
    }
    return max
  }
  // Weekend intensity is pinned at 100/255 (0.6.32; 150 measured
  // the same in the framebuffer but looked undimmed on device).
  assert.equal(RICH_WEEKEND_INTENSITY, 100)
  assert.equal(rowMax(en, 0), RICH_WEEKEND_INTENSITY)
  assert.equal(rowMax(en, 1), 255)
  // Column 4 holds day 1 in row 0; column 3 is empty there and,
  // with the rules gone, stays black.
  assert.ok(maxInColumn(en, 4) > 32)
  assert.equal(maxInColumn(en, 3), 0)
  // Other months have no box highlight.
  const other = renderRichCalendarFramebuffer({
    ...input, year: 2027, month: 5, language: 'en',
  })
  assert.notDeepEqual(other, en)
  // PNG encoder round-trips dimensions for an arbitrary size.
  const png = encodeGrayscalePng(new Uint8Array(10 * 10).fill(128), 10, 10)
  assert.equal(new DataView(png.buffer, png.byteOffset).getUint32(16), 10)
})

test('widget weekday header: thin strokes survive, weekdays not dimmed', () => {
  // 0.6.35 device report: at 13px the Light atlas thin horizontal
  // strokes (Tue/Thu T bar, Fri F bar, i stem) fell between bilinear
  // sample points and looked clipped or weekend-dimmed. The widget
  // weekday row now uses area-average sampling. Pin by pixels for
  // both languages and all three week starts: weekend columns cap
  // at the weekend intensity, weekday columns stay clearly brighter,
  // and the English top-stroke band carries real ink.
  for (const language of ['en', 'ja']) {
    for (const weekStart of [0, 1, 6]) {
      const fb = renderRichWidgetFramebuffer({
        year: 2027, month: 1,
        today: { year: 2027, month: 1, day: 2 },
        language, weekStart,
      })
      for (let columnIndex = 0; columnIndex < 7; columnIndex++) {
        const dow = (weekStart + columnIndex) % 7
        const weekend = dow === 0 || dow === 6
        let max = 0
        let topInk = 0
        const x0 = Math.floor((columnIndex * 200) / 7)
        const x1 = Math.floor(((columnIndex + 1) * 200) / 7)
        for (let y = 0; y < 30; y++) {
          for (let x = x0; x < x1; x++) {
            const value = fb[y * 200 + x]
            if (value > max) max = value
            if (y <= 13) topInk += value
          }
        }
        const label = `${language} weekStart=${weekStart} dow=${dow}`
        if (weekend) {
          assert.ok(max <= RICH_WEEKEND_INTENSITY, `${label} weekend max ${max}`)
          assert.ok(max > 50, `${label} weekend still visible ${max}`)
        } else {
          assert.ok(max >= 170, `${label} weekday max ${max}`)
        }
        if (language === 'en' && !weekend) {
          // Top bars of T/F and capitals reach y<=13 with real ink;
          // the pre-0.6.35 sampling left Tue/Thu/Fri near-empty here.
          assert.ok(topInk >= 800, `${label} top ink ${topInk}`)
        }
      }
    }
  }
  // Backend weekday row uses the same area sampling.
  const backendRich = readText('../backend/rich-widget.mjs')
  assert.ok(backendRich.includes('sampleGlyphArea'))
  const richSource = readText('../src/rich-calendar.ts')
  assert.ok(richSource.includes('weekdayAreaSample: true'))
})

test('widget today marker: widened box clears two-digit days', () => {
  // 0.6.38: the widget today box half-width 13 -> 13.5px and the
  // day-digit baseline 20 -> 21 (digit ink sat about 1.5px above
  // the cell/marker center). Measured before: two-digit ink left
  // only about 0.8-1.8px to the frame inner edge; no overlap, but
  // cramped in the preview. Pin for every day of a 31-day month
  // and all week starts: no marker/digit overlap, clearance on
  // both sides, digit vertically centered, marker ink inside the
  // canvas and clear of neighbouring digits/rows.
  const richSource = readText('../src/rich-calendar.ts')
  assert.ok(richSource.includes('todayBoxHalfWidth: 13.5'))
  assert.ok(richSource.includes('dayBaselineOffset: 21'))
  const backendRich = readText('../backend/rich-widget.mjs')
  assert.ok(backendRich.includes('todayBoxHalfWidth: 13.5'))
  assert.ok(backendRich.includes('dayBaselineOffset: 21'))
  // Plugin marker unchanged (half-width 18).
  assert.ok(richSource.includes('todayBoxHalfWidth: 18'))
  for (const weekStart of [0, 1, 6]) {
    const base = { year: 2027, month: 1, language: 'en', weekStart }
    const noToday = renderRichWidgetFramebuffer({
      ...base, today: { year: 2027, month: 2, day: 1 },
    })
    const firstDay = new Date(2027, 0, 1).getDay()
    const offset = (firstDay - weekStart + 7) % 7
    for (let day = 1; day <= 31; day++) {
      const fb = renderRichWidgetFramebuffer({
        ...base, today: { year: 2027, month: 1, day },
      })
      const cell = offset + day - 1
      const column = cell % 7
      const row = Math.floor(cell / 7)
      const centerX = column * (200 / 7) + 100 / 7
      const cellTop = 35 + row * 27
      const cellCenterY = cellTop + 13.5
      // Digit ink bbox from the no-today rendering, inside the cell.
      let minX = 200, maxX = -1, minY = 200, maxY = -1
      for (let y = cellTop; y < cellTop + 27; y++) {
        for (let x = Math.floor(column * (200 / 7));
             x < Math.ceil((column + 1) * (200 / 7)); x++) {
          if (noToday[y * 200 + x] > 0) {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x)
            minY = Math.min(minY, y); maxY = Math.max(maxY, y)
          }
        }
      }
      const label = `weekStart=${weekStart} day=${day}`
      assert.ok(maxX >= 0, `${label} digit ink`)
      // Clearance to the frame inner ink edge (nominal half-width
      // 13.5, frame coverage extends about 1.25px each side of the
      // nominal edge, so the inner ink edge is at 12.25).
      assert.ok(minX - (centerX - 12.25) >= 0.35,
        `${label} left clearance ${minX - (centerX - 12.25)}`)
      assert.ok((centerX + 12.25) - (maxX + 1) >= 0.35,
        `${label} right clearance ${(centerX + 12.25) - (maxX + 1)}`)
      // Digit ink vertically centered in the cell (within 1px).
      const digitCenterY = (minY + maxY + 1) / 2
      assert.ok(Math.abs(digitCenterY - cellCenterY) <= 1,
        `${label} digit centerY ${digitCenterY} vs ${cellCenterY}`)
      // Marker diff pixels: inside the canvas, no overlap with
      // digit ink on weekdays (weekend digits brighten when they
      // become today, so coincidence there is the digit itself),
      // and clear of ink outside this cell (neighbours/rows).
      const dow = (weekStart + column) % 7
      const weekend = dow === 0 || dow === 6
      for (let y = 0; y < 200; y++) {
        for (let x = 0; x < 200; x++) {
          const index = y * 200 + x
          if (fb[index] === noToday[index]) continue
          assert.ok(x >= 0 && x < 200 && y >= 0 && y < 200, label)
          if (!weekend) {
            assert.equal(noToday[index], 0,
              `${label} marker overlaps digit at ${x},${y}`)
          }
          const inCell = y >= cellTop && y < cellTop + 27 &&
            x >= Math.floor(column * (200 / 7)) &&
            x < Math.ceil((column + 1) * (200 / 7))
          if (!inCell) {
            // Antialiasing may cross the cell edge by a pixel, but
            // must stay clear of neighbouring ink.
            assert.equal(noToday[index], 0,
              `${label} marker reaches neighbour ink at ${x},${y}`)
            assert.ok(Math.abs(x - centerX) <= 15,
              `${label} marker x extent ${x}`)
            assert.ok(Math.abs(y + 0.5 - cellCenterY) <= 13,
              `${label} marker y extent ${y}`)
          }
        }
      }
    }
  }
})

test('assumed today 2027-01-22: marker on the 22nd, widget and plugin', () => {
  // Visual-check fixture requested for device trial: pretend
  // today is Friday 22 Jan 2027 and pin the whole expression --
  // month line, weekday header, and the today marker landing on
  // the two-digit 22 without touching the digits -- on both the
  // widget image (card/expanded share it) and the plugin.
  assert.equal(new Date(2027, 0, 22).getDay(), 5) // Friday
  assert.equal(formatMonthLine(2027, 1, 'en'), 'Jan 2027')
  assert.equal(formatMonthLine(2027, 1, 'ja'), '令和9年1月')
  assert.equal(weekdayLabel(5, 'en'), 'Fri')
  assert.equal(weekdayLabel(5, 'ja'), '金')
  const today = { year: 2027, month: 1, day: 22 }
  // Jan 2027, Sunday week start: the 1st is a Friday (offset 5),
  // so the 22nd is column 5 (Fri), row 3 on both surfaces.
  const surfaces = [
    {
      name: 'widget', width: 200, height: 200,
      columnPitch: 200 / 7, firstRowTop: 35, rowHeight: 27,
      render: (input) => renderRichWidgetFramebuffer(input),
    },
    {
      name: 'plugin', width: RICH_CANVAS.width, height: RICH_CANVAS.height,
      columnPitch: 46, firstRowTop: 56, rowHeight: 28,
      render: (input) => renderRichCalendarFramebuffer(input),
    },
  ]
  for (const surface of surfaces) {
    for (const language of ['en', 'ja']) {
      const base = { year: 2027, month: 1, language, weekStart: 0 }
      const fb = surface.render({ ...base, today })
      const noToday = surface.render({
        ...base, today: { year: 2027, month: 2, day: 22 },
      })
      const label = `${surface.name} ${language} 2027-01-22`
      const column = 5
      const row = 3
      const centerX = column * surface.columnPitch + surface.columnPitch / 2
      const cellTop = surface.firstRowTop + row * surface.rowHeight
      const cellCenterY = cellTop + surface.rowHeight / 2
      // Digit ink of the 22 from the no-today rendering.
      let minX = surface.width, maxX = -1, minY = surface.height, maxY = -1
      for (let y = cellTop; y < cellTop + surface.rowHeight; y++) {
        for (let x = Math.floor(column * surface.columnPitch);
             x < Math.ceil((column + 1) * surface.columnPitch); x++) {
          if (noToday[y * surface.width + x] > 0) {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x)
            minY = Math.min(minY, y); maxY = Math.max(maxY, y)
          }
        }
      }
      assert.ok(maxX > minX, `${label} two-digit ink`)
      // Marker diff (Friday digit is already full brightness, so
      // the diff is the marker alone): present, centered on the
      // 22nd's cell, and never overlapping the digit ink.
      let diffCount = 0
      let diffMinX = surface.width, diffMaxX = -1
      let diffMinY = surface.height, diffMaxY = -1
      for (let y = 0; y < surface.height; y++) {
        for (let x = 0; x < surface.width; x++) {
          const index = y * surface.width + x
          if (fb[index] === noToday[index]) continue
          diffCount++
          diffMinX = Math.min(diffMinX, x); diffMaxX = Math.max(diffMaxX, x)
          diffMinY = Math.min(diffMinY, y); diffMaxY = Math.max(diffMaxY, y)
          assert.equal(noToday[index], 0,
            `${label} marker overlaps ink at ${x},${y}`)
        }
      }
      assert.ok(diffCount > 50, `${label} marker pixels ${diffCount}`)
      assert.ok(Math.abs((diffMinX + diffMaxX + 1) / 2 - centerX) <= 1,
        `${label} marker centerX ${(diffMinX + diffMaxX + 1) / 2} vs ${centerX}`)
      assert.ok(Math.abs((diffMinY + diffMaxY + 1) / 2 - cellCenterY) <= 1,
        `${label} marker centerY ${(diffMinY + diffMaxY + 1) / 2} vs ${cellCenterY}`)
      // Digits sit inside the marker frame with clearance.
      assert.ok(minX > diffMinX && maxX < diffMaxX,
        `${label} digit x ${minX}-${maxX} inside marker ${diffMinX}-${diffMaxX}`)
      assert.ok(minY > diffMinY && maxY < diffMaxY,
        `${label} digit y ${minY}-${maxY} inside marker ${diffMinY}-${diffMaxY}`)
      // Vertical margins inside the frame are balanced (0.6.40:
      // the plugin digit sat high, about 1px top / 4px bottom for
      // the 22nd; baseline 20 -> 21.5 makes both about 2.5px.
      // The widget was already balanced at about 3px each).
      const topMargin = minY - diffMinY
      const bottomMargin = diffMaxY - maxY
      assert.ok(Math.abs(topMargin - bottomMargin) <= 1,
        `${label} margins top ${topMargin} bottom ${bottomMargin}`)
      assert.ok(topMargin >= 2 && bottomMargin >= 2,
        `${label} margins top ${topMargin} bottom ${bottomMargin}`)
    }
  }
  // Weekday header pixels for the same fixture: Fri column is a
  // weekday (bright), Sun/Sat columns stay weekend-dimmed, on the
  // widget image; the plugin month line carries ink at the top.
  const widget = renderRichWidgetFramebuffer({
    year: 2027, month: 1, today, language: 'en', weekStart: 0,
  })
  const columnMax = (column) => {
    let max = 0
    for (let y = 0; y < 30; y++) {
      for (let x = Math.floor(column * 200 / 7);
           x < Math.floor((column + 1) * 200 / 7); x++) {
        max = Math.max(max, widget[y * 200 + x])
      }
    }
    return max
  }
  assert.ok(columnMax(5) >= 170, `Fri header max ${columnMax(5)}`)
  assert.ok(columnMax(0) <= RICH_WEEKEND_INTENSITY, 'Sun dimmed')
  assert.ok(columnMax(6) <= RICH_WEEKEND_INTENSITY, 'Sat dimmed')
  const plugin = renderRichCalendarFramebuffer({
    year: 2027, month: 1, today, language: 'en', weekStart: 0,
  })
  let monthInk = 0
  for (let y = 0; y < 30; y++) {
    for (let x = 0; x < RICH_CANVAS.width; x++) {
      monthInk += plugin[y * RICH_CANVAS.width + x]
    }
  }
  assert.ok(monthInk > 0, 'plugin month line ink')
  // Backend tiles for the same assumed date are byte-identical
  // to the src widget rendering (live response path).
  const srcTiles = renderRichWidgetTiles({
    year: 2027, month: 1, today, language: 'en', weekStart: 0,
  })
  const backendTiles = backendRichTilePngs({
    year: 2027, month: 1, today, language: 'en', weekStart: 0,
    weekdayLabels: WEEKDAY_EN,
  })
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(backendTiles[i], srcTiles[i].png, `tile ${i}`)
  }
})

test('widget manifest and layout: no rich config, image containers, defaultData', () => {
  const manifest = readJson('../public/widget/manifest.json')
  assert.deepEqual(manifest.config.language.enum, ['en', 'ja'])
  assert.equal(
    manifest.config.language.source.localStorage,
    'calwatch.widget.language'
  )
  assert.equal(manifest.data.request.query.language.from, 'config.language')
  // Version negotiation rides the same proven config route.
  assert.equal(manifest.data.request.query.api.from, 'config.api')
  assert.equal(manifest.data.request.query.appVersion.from, 'config.appVersion')
  assert.deepEqual(manifest.config.api.enum, ['3'])
  assert.equal(manifest.config.api.source.localStorage, 'calwatch.widget.api')
  assert.equal(
    manifest.config.appVersion.source.localStorage,
    'calwatch.widget.appVersion'
  )
  // Test view declaration (0.6.40) rides the same config route:
  // only test=1 makes the backend pretend today is 22 Jan 2027.
  assert.deepEqual(manifest.config.test.enum, ['0', '1'])
  assert.equal(
    manifest.config.test.source.localStorage,
    'calwatch.widget.test'
  )
  assert.equal(manifest.config.test.required, false)
  assert.equal(manifest.data.request.query.test.from, 'config.test')
  assert.equal(manifest.defaultData.config.test, '0')
  assert.deepEqual(manifest.config.appVersion.enum, ['0.6.41'])
  // Rich toggle removed (0.6.34): no rich config or query. The app
  // still mirrors the legacy key as '1' for the previous widget.
  assert.ok(!('rich' in manifest.config))
  assert.ok(!('rich' in manifest.data.request.query))
  const main = readText('../src/main.ts')
  assert.ok(main.includes('WIDGET_API_KEY, BACKEND_API_VERSION'))
  assert.ok(main.includes('WIDGET_APP_VERSION_KEY, APP_VERSION'))
  assert.ok(main.includes("WIDGET_RICH_KEY, '1'"))
  assert.ok(main.includes('WIDGET_TEST_KEY, testMode ?'))
  assert.ok(!JSON.stringify(manifest).includes('dateFormat'))
  // defaultData is the app preview sample (0.6.38): the fixed
  // Dec 2026 rich calendar (month text, empty plain columns, and
  // the rich0-rich3 image tiles), so the preview shows the same
  // calendar as live data instead of the month line alone. Live
  // data replaces it on the first fetch.
  assert.equal(manifest.defaultData.config.api, '3')
  assert.equal(manifest.defaultData.config.appVersion, '0.6.41')
  assert.ok(!('rich' in manifest.defaultData.config))
  assert.equal(manifest.defaultData.config.language, 'en')
  assert.equal(manifest.defaultData.response.header.trim(), 'Dec 2026')
  assert.equal(manifest.defaultData.response.ecol3.trim(), 'Dec 2026')
  assert.equal(manifest.defaultData.response.col0, '')
  assert.equal(manifest.defaultData.response.ecol0, '')
  assert.equal(
    manifest.defaultData.response.headerExpanded.trim(),
    'Mon, 28 Dec 2026 16:24'
  )
  for (let i = 0; i < 4; i++) {
    assert.equal(manifest.bindings[`rich${i}`].from, `data.rich${i}`)
    assert.equal(manifest.data.responseMap[`rich${i}`], `$.rich${i}`)
    // Preview sample tiles are present (0.6.38) and are real
    // 100x100 PNGs, matching the layout image containers.
    const png = Buffer.from(manifest.defaultData.response[`rich${i}`], 'base64')
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
    const view = new DataView(png.buffer, png.byteOffset)
    assert.equal(view.getUint32(16), 100)
    assert.equal(view.getUint32(20), 100)
  }
  // The preview response stays far below the 256KB widget limit,
  // and every response field is bound and mapped (no extras).
  const previewBytes = Buffer.byteLength(
    JSON.stringify(manifest.defaultData.response)
  )
  assert.ok(previewBytes < 256 * 1024, `preview ${previewBytes} bytes`)
  assert.deepEqual(
    Object.keys(manifest.defaultData.response).sort(),
    Object.keys(manifest.data.responseMap).sort()
  )
  for (const name of Object.keys(manifest.defaultData.response)) {
    assert.equal(manifest.bindings[name].from, `data.${name}`)
    assert.equal(manifest.data.responseMap[name], `$.${name}`)
  }
  const layout = readJson('../public/widget/layout.json')
  const expectedImageX = { card: 76, expanded: 188 }
  for (const view of ['card', 'expanded']) {
    // Text declaration (8, incl. month text and the retained plain
    // columns) plus 4 image containers: 12 total, the documented maximum
    // shape (8 text + 4 image). Names rich0-rich3 are shared across
    // views so both use the same binding and response fields.
    assert.equal(layout[view].containerTotalNum, 12)
    assert.equal(layout[view].textObject.length, 8)
    assert.equal(layout[view].imageObject.length, 4)
    for (const [index, image] of layout[view].imageObject.entries()) {
      assert.equal(image.containerName, `rich${index}`)
      assert.equal(image.containerID, 9 + index)
      assert.equal(image.width, 100)
      assert.equal(image.height, 100)
      assert.equal(
        image.xPosition,
        expectedImageX[view] + (index % 2) * 100
      )
      // Image sits below the month text (0.6.34): card header
      // y=32, image y=60; expanded month y=46, image y=74.
      assert.equal(
        image.yPosition,
        (view === 'card' ? 60 : 74) + Math.floor(index / 2) * 100
      )
      // Above every text container in zOrder value (0.6.33 hedge
      // kept): text 0-7, images 8-11. The month text does not
      // overlap the image area, and calendar columns are empty,
      // so stacking cannot hurt either way.
      assert.ok(
        image.zOrderIndex >
          Math.max(...layout[view].textObject.map((t) => t.zOrderIndex))
      )
    }
    const ids = [...layout[view].textObject, ...layout[view].imageObject]
      .map((object) => object.containerID)
    assert.equal(new Set(ids).size, 12)
    // zOrderIndex must be unique per page: evenhub upload rejects
    // duplicates ("duplicate zOrderIndex 1 across containers on the
    // same page", 0.6.31 first upload attempt).
    const zOrders = [...layout[view].textObject, ...layout[view].imageObject]
      .map((object) => object.zOrderIndex)
    assert.equal(new Set(zOrders).size, 12)
    // Initial text content stays within the documented 32-byte
    // limit (all empty here; data arrives via bindings).
    for (const text of layout[view].textObject) {
      assert.ok(
        Buffer.byteLength(text.content) <= 32,
        `${view} ${text.containerName} initial content`
      )
    }
    // Header keeps the highest text zOrder; in expanded view the
    // wide month column keeps the lowest (relative text order is
    // unchanged from 0.6.32, only the group moved below images).
    const header = layout[view].textObject.find((t) =>
      t.containerName.startsWith('header')
    )
    assert.equal(
      header.zOrderIndex,
      Math.max(...layout[view].textObject.map((t) => t.zOrderIndex))
    )
    if (view === 'expanded') {
      const month = layout[view].textObject.find(
        (t) => t.containerName === 'ecol3'
      )
      for (const column of layout[view].textObject) {
        if (column !== header && column !== month) {
          assert.ok(month.zOrderIndex < column.zOrderIndex)
        }
      }
    }
  }
  // Phone preview always follows the rich design (weekend dimming,
  // rounded-rectangle today, not an ellipse).
  const phone = readText('../src/phone-ui.ts')
  assert.ok(phone.includes("parts.grid.className = 'phone-calendar rich'"))
  const css = readText('../src/phone.css')
  assert.ok(css.includes('.phone-calendar.rich .weekend'))
  const richTodayCss = css.slice(css.indexOf('.phone-calendar.rich .day.today'))
  assert.ok(richTodayCss.includes('border-radius: 8px'))
  assert.ok(!richTodayCss.includes('border-radius: 999px'))
  // Widget canvas ceiling: 4x100x100 in 2x2 bounds it to 200x200,
  // centered horizontally in both views and placed below the
  // month text (card y=60, expanded y=74; bottoms 260/274 of 288).
  assert.equal(RICH_WIDGET_CANVAS.width, 2 * 100)
  assert.equal(RICH_WIDGET_CANVAS.height, 2 * 100)
  assert.equal(RICH_WIDGET_CANVAS.cardX, (352 - 200) / 2)
  assert.equal(RICH_WIDGET_CANVAS.expandedX, (576 - 200) / 2)
  assert.equal(RICH_WIDGET_CANVAS.cardY, 60)
  assert.equal(RICH_WIDGET_CANVAS.expandedY, 74)
})

test('widget preview defaultData matches the live rich rendering', async () => {
  // 0.6.38: the Even app preview (manifest defaultData) shows the
  // current rich calendar on both the card and the expanded view
  // (shared rich0-rich3 tiles), not just the month line. The
  // sample is fixed: Mon, 28 Dec 2026 16:24, English, Sunday week
  // start, no personal data. Regenerate with
  // scripts/generate-widget-preview.mjs after rendering changes.
  const manifest = readJson('../public/widget/manifest.json')
  const preview = manifest.defaultData.response
  // Tiles are byte-identical to the backend generation path the
  // live api=3 response uses, for the fixed sample date (today
  // boxed on the 28th, dimmed weekends, Light weekday header).
  const expectedTiles = backendRichTilePngs({
    year: 2026,
    month: 12,
    today: { year: 2026, month: 12, day: 28 },
    language: 'en',
    weekStart: 0,
    weekdayLabels: [0, 1, 2, 3, 4, 5, 6].map((dow) =>
      weekdayLabel(dow, 'en')
    ),
  }).map((png) => Buffer.from(png).toString('base64'))
  for (let i = 0; i < 4; i++) {
    assert.equal(preview[`rich${i}`], expectedTiles[i], `rich${i}`)
  }
  // Text fields match the live api=3 response shape for the same
  // month/language: month text on card header and expanded ecol3,
  // plain calendar columns empty, same field set. (The live
  // headerExpanded carries the real current time, so only its
  // fixed sample value is pinned, in the manifest test above.)
  const live = await fetchCalendar(
    'year=2026&month=12&api=3&appVersion=0.6.41&language=en&weekStart=0&timeZone=Asia/Tokyo'
  )
  assert.deepEqual(Object.keys(preview), Object.keys(live.data))
  assert.equal(preview.header, live.data.header)
  assert.equal(preview.ecol3, live.data.ecol3)
  for (const name of [
    'col0', 'col1', 'col2', 'col3', 'col4', 'col5', 'col6',
    'ecol0', 'ecol1', 'ecol2', 'ecol4', 'ecol5', 'ecol6',
  ]) {
    assert.equal(preview[name], live.data[name], name)
  }
  assert.ok(live.bytes < 256 * 1024, `live response ${live.bytes} bytes`)
})

test('test view: pretend today is 2027-01-22, plugin and widget (0.6.40)', async () => {
  // The glasses-menu Test item and the phone-screen toggle are
  // linked (0.6.40): both switch the plugin and the widget to
  // Friday 22 Jan 2027 so the two-digit today marker can be
  // checked on device on every surface. State is session-only
  // (not saved in settings; the widget mirror key is rewritten
  // to 0 on startup), the clock keeps the real time, and only a
  // request declaring test=1 gets the pretend date.
  assert.deepEqual({ ...TEST_TODAY }, { year: 2027, month: 1, day: 22 })
  assert.equal(TEST_TODAY_DOW, 5)
  assert.equal(
    new Date(TEST_TODAY.year, TEST_TODAY.month - 1, TEST_TODAY.day).getDay(),
    TEST_TODAY_DOW
  )
  // Header date line in test view: 22 Jan date, real clock.
  const parts = { ...TEST_TODAY, dow: TEST_TODAY_DOW, hour: 14, minute: 32, second: 5 }
  assert.equal(formatDateLine(parts, 'en', true), 'Fri, 22 Jan 2027 14:32:05')
  assert.equal(formatDateLine(parts, 'ja', true), '2027/1/22(金)14:32:05')
  assert.equal(formatMonthLine(TEST_TODAY.year, TEST_TODAY.month, 'en'), 'Jan 2027')
  assert.equal(formatMonthLine(TEST_TODAY.year, TEST_TODAY.month, 'ja'), '令和9年1月')
  // Wiring: starts off, getToday/header follow the flag, the menu
  // handler toggles both ways without saving, and settings
  // storage never carries the flag.
  const main = readText('../src/main.ts')
  assert.ok(main.includes('let testMode = false'))
  assert.ok(main.includes('if (testMode) return { ...TEST_TODAY }'))
  assert.ok(main.includes('dow: TEST_TODAY_DOW'))
  const handler = main.slice(
    main.indexOf('MENU_ITEM_TEST) {'),
    main.indexOf('return\n  }\n\n  const textEvent')
  )
  assert.ok(handler.includes('void setTestMode(!testMode)'))
  const setTest = main.slice(
    main.indexOf('async function setTestMode'),
    main.indexOf('async function saveSettings')
  )
  assert.ok(setTest.includes('testMode = on'))
  assert.ok(setTest.includes('today = getToday()'))
  assert.ok(setTest.includes('current = { year: today.year, month: today.month }'))
  assert.ok(setTest.includes('phoneUi.updateTestMode(testMode)'))
  assert.ok(setTest.includes('await saveSettings()'))
  // Phone toggle wiring stays, but its display is commented out
  // since 0.6.41 (same for the glasses-menu item): the row is
  // built but never appended, so nothing shows. Uncommenting the
  // append lines re-enables it.
  assert.ok(main.includes('onTestModeChange: (on: boolean) => {'))
  assert.ok(main.includes('void setTestMode(on)'))
  const phone = readText('../src/phone-ui.ts')
  assert.ok(phone.includes('Test View (22 Jan 2027)'))
  assert.ok(phone.includes('handlers.onTestModeChange(testInput.checked)'))
  assert.ok(phone.includes('updateTestMode(on)'))
  const activePhone = phone
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')
  assert.ok(!activePhone.includes('controlCard.append(testRow)'))
  assert.ok(phone.includes('// controlCard.append(testRow)'))
  // Mirror key: written from the flag on every save, and startup
  // saves with the flag off, so a stale 1 never survives reopening.
  assert.ok(main.includes("WIDGET_TEST_KEY, testMode ? '1' : '0'"))
  assert.ok(main.includes('let testMode = false'))
  assert.ok(!serializeSettings(DEFAULT_SETTINGS).includes('test'))
  assert.ok(!('testMode' in parseSettings('{"testMode":true}')))
  // Backend: only api=3 with test=1 pretends. Month, expanded
  // date line, and tiles all follow 22 Jan 2027; the clock keeps
  // the real time (only the date part is pinned here).
  const testEn = await fetchCalendar(
    'api=3&appVersion=0.6.41&language=en&weekStart=0&timeZone=Asia/Tokyo&test=1'
  )
  assert.equal(testEn.data.header.trim(), 'Jan 2027')
  assert.equal(testEn.data.ecol3.trim(), 'Jan 2027')
  assert.match(testEn.data.headerExpanded.trim(),
    /^Fri, 22 Jan 2027 \d{2}:\d{2}$/)
  assert.ok(testEn.bytes < 256 * 1024, `test response ${testEn.bytes}`)
  const expectedTiles = backendRichTilePngs({
    year: 2027, month: 1, today: { year: 2027, month: 1, day: 22 },
    language: 'en', weekStart: 0, weekdayLabels: WEEKDAY_EN,
  }).map((png) => Buffer.from(png).toString('base64'))
  for (let i = 0; i < 4; i++) {
    assert.equal(testEn.data[`rich${i}`], expectedTiles[i], `rich${i}`)
  }
  const testJa = await fetchCalendar(
    'api=3&language=ja&weekStart=0&timeZone=Asia/Tokyo&test=1'
  )
  assert.equal(testJa.data.header.trim(), '令和9年1月')
  assert.match(testJa.data.headerExpanded.trim(),
    /^2027\/1\/22\(金\)\d+:\d{2}$/)
  // Even an explicit other year/month is overridden in test view.
  const testForced = await fetchCalendar(
    'year=2026&month=12&api=3&language=en&timeZone=Asia/Tokyo&test=1'
  )
  assert.equal(testForced.data.header.trim(), 'Jan 2027')
  // No declaration, test=0, and invalid values: normal response,
  // byte-identical to the same request without the parameter
  // (same minute; retry once if the minute rolls over).
  const normalQuery =
    'year=2026&month=12&api=3&language=en&timeZone=Asia/Tokyo'
  const normal = await fetchCalendar(normalQuery)
  for (const suffix of ['&test=0', '&test=yes', '&test=2', '&test=']) {
    const other = await fetchCalendar(normalQuery + suffix)
    if (other.data.headerExpanded !== normal.data.headerExpanded) {
      const retry = await fetchCalendar(normalQuery)
      assert.deepEqual(other.data, retry.data, suffix)
    } else {
      assert.deepEqual(other.data, normal.data, suffix)
    }
  }
  // Legacy and api=2 ignore test=1 entirely (unchanged fields
  // and month), so published/old clients never see the pretend
  // date even if the parameter somehow arrives.
  const legacyTest = await fetchCalendar(
    'year=2026&month=12&timeZone=Asia/Tokyo&test=1'
  )
  assert.equal(legacyTest.data.header.trim(), '2026/12')
  assert.ok(!('rich0' in legacyTest.data))
  const api2Test = await fetchCalendar(
    'year=2026&month=12&api=2&language=en&timeZone=Asia/Tokyo&test=1'
  )
  assert.equal(api2Test.data.header.trim(), 'Dec 2026')
  assert.ok(!('rich0' in api2Test.data))
  // Backend sources carry the same gate (worker + local server).
  for (const path of ['../backend/worker.js', '../backend/server.cjs']) {
    const backend = readText(path)
    assert.ok(
      backend.includes("test: api >= 3 && searchParams.get('test') === '1'"),
      path
    )
    assert.ok(backend.includes('const TEST_TODAY = { year: 2027, month: 1, day: 22 }'), path)
  }
})

test('version carriers and listing text limits', () => {
  const app = readJson('../app.json')
  const pkg = readJson('../package.json')
  const lock = readJson('../package-lock.json')
  assert.equal(app.version, '0.6.41')
  assert.equal(pkg.version, app.version)
  assert.equal(lock.version, app.version)
  assert.equal(lock.packages[''].version, app.version)
  assert.ok(pkg.scripts.test.includes('node --test'))
  // Listing text for the safe-runner update job.
  assert.ok(app.tagline.length > 0 && app.tagline.length <= 50)
  assert.ok(app.description.length > 0 && app.description.length <= 2000)
  for (const paragraph of app.description.split('\n\n')) {
    assert.ok(!paragraph.includes('\n'), 'no line breaks inside a paragraph')
  }
  assert.ok(app.description.includes('English'))
  assert.ok(app.description.includes('日本語'))
  // Listing text says the calendar is an image with the dashboard
  // month line as plain text; no toggle / off-by-default wording.
  assert.ok(app.description.includes('drawn as an image'))
  assert.ok(app.description.includes('month line stays as plain text'))
  assert.ok(!app.description.includes('off by default'))
  assert.ok(!app.description.includes('rich calendar on/off'))
  assert.ok(app.description.includes('rounded rectangle'))
  assert.ok(!app.description.includes('circled'))
})
