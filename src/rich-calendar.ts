// リッチ表示（0.6.30試作、0.6.31でウィジェットへ拡張、0.6.34で
// 一本化）: カレンダー本体を常に画像で描く。切替は廃止した。
//
// 方式は Next Ride の知見を踏襲する: 事前レンダリングしたグリフ
// アトラス（rich-font-atlas-data.ts、OFLフォント由来）を実行時に
// ブリットしてグレースケールPNGを作る。フォントファイルも
// ネットワーク取得もない。Next Ride の Inter SemiBold アトラスは
// 数字と一部の文字だけ（出発時刻用に絞った文字集合）で曜日・月名・
// 日本語の漢字が無いため、同じ方式で Noto Sans Regular +
// Noto Sans CJK JP Regular から生成した
// （scripts/generate-rich-font-atlas.py。0.6.30の SemiBold は実機で
// ボールド過ぎたため 0.6.31 で一段細くした。CJK は元々 Regular）。
//
// 範囲と上限:
// - プラグイン: キャンバスはプレーン表示のグリッド領域と同じ
//   322×224px（x=127, y=46）。プラグインの画像コンテナ上限
//   288×144px・4個に収まるよう 161×112px のタイル4枚（2×2）。
//   ヘッダー（毎秒の時計）はテキストのままで、画像化は月送り・
//   設定変更・日付変更のときだけ。毎秒の画像生成・送信はしない。
// - ウィジェット（カード／タップ時全画面、0.6.31）: 画像は
//   1ビュー最大4個・各100×100px以内（公式ドキュメント）なので
//   200×200px（100×100タイル2×2）が上限。322×224pxのグリッドを
//   そのままは覆えないため、ウィジェット専用に詰めた 200×200px
//   キャンバスを別に描く。0.6.34で年月行を画像から外して
//   プレーンテキスト（カード header／全画面 ecol3先頭行）にし、
//   画像の全高200pxを曜日＋6週へ配分した（行高25→27px）。
//   生成はバックエンド
//   （backend/rich-widget.mjs、同じアトラス・同じ描画で、テストで
//   バイト一致を固定）。ここのウィジェット描画はその正本で、
//   プラグイン自体は使わない。更新はウィジェットの60秒間隔で、
//   毎秒生成にはならない。カード／全画面は同じタイルを共有し
//   （layout.json の同名コンテナ＋同一binding）、応答に載るのは
//   4枚分だけ。
// - 意匠（0.6.32是正）: 罫線なし、週末は輝度100/255まで落として
//   実際に薄く見えるようにし（0.6.31の150は実機・プレビューで
//   ほぼ同輝度に見えた）、今日はセルに合う角丸四角の輪郭で囲む
//   （横長楕円は妙だという実機指摘。Dalbitの角丸四角が参考）。
// - プラグインは0.6.33でLightアトラス＋小さい数字（日付
//   24→20px、年月26→22px、曜日20→17px）へ。ウィジェットも
//   0.6.34でボールド感を下げるためRegular→Lightへそろえた
//   （CJKは元々Regular。Regularアトラスは戻し用に残す）。
// - PNGは無圧縮DEFLATE（stored blocks）。プラグインのタイルは
//   1枚約18KB・4枚約72KB（月送り等のときだけ送信）、ウィジェット
//   のタイルは1枚約10KB・base64で4枚約54KB（応答256KB以内）。

import { ATLAS_SIZE, type AtlasGlyph } from './rich-font-atlas-data.ts'
import { RICH_FONT_ATLAS as RICH_FONT_ATLAS_LIGHT } from './rich-font-atlas-light-data.ts'
import { formatMonthLine, weekdayLabel, type Language, type WeekStart } from './settings.ts'

export const RICH_CANVAS = {
  x: 127,
  y: 46,
  width: 322,
  height: 224,
  tileWidth: 161,
  tileHeight: 112,
  columns: 7,
  columnPitch: 46,
} as const

/**
 * ウィジェット用キャンバス（0.6.31）。画像上限100×100px×4個から
 * 200×200pxが最大で、カード（352×288）では x=76・y=60（年月
 * テキスト header y=32 の直下）、タップ時全画面（576×288）では
 * x=188・y=74（年月テキスト ecol3 y=46 の直下）に置く
 * （layout.json、0.6.34。以前は年月も画像内だったため両方y=44）。
 * タイル名 rich0〜rich3 は両ビュー共通で、同じbindingを共有する。
 */
export const RICH_WIDGET_CANVAS = {
  width: 200,
  height: 200,
  tileWidth: 100,
  tileHeight: 100,
  columns: 7,
  columnPitch: 200 / 7,
  cardX: 76,
  expandedX: 188,
  cardY: 60,
  expandedY: 74,
} as const

export interface RichTile {
  containerID: number
  containerName: string
  xPosition: number
  yPosition: number
  width: number
  height: number
  png: Uint8Array
}

type RichAtlas = Record<string, AtlasGlyph>

const decodedCache = new Map<string, Uint8Array>()

/** Decode one glyph: base64 -> RLE -> packed 4-bit -> 8-bit grayscale. */
export function decodeAtlasGlyph(
  ch: string,
  atlas: RichAtlas = RICH_FONT_ATLAS_LIGHT
): Uint8Array {
  const cacheKey = `${atlas === RICH_FONT_ATLAS_LIGHT ? 'light' : 'other'}:${ch}`
  const cached = decodedCache.get(cacheKey)
  if (cached) return cached
  const glyph = atlas[ch]
  const pixels = new Uint8Array(glyph ? glyph.w * glyph.h : 0)
  if (glyph && glyph.d) {
    const binary = atob(glyph.d)
    const packed: number[] = []
    for (let i = 0; i < binary.length; ) {
      const control = binary.charCodeAt(i++)
      if (control < 128) {
        for (let n = 0; n <= control; n++) packed.push(binary.charCodeAt(i++))
      } else {
        const value = binary.charCodeAt(i++)
        for (let n = 0; n < control - 127; n++) packed.push(value)
      }
    }
    for (let i = 0; i < pixels.length; i++) {
      const byte = packed[i >> 1] ?? 0
      const nibble = i % 2 === 0 ? byte >> 4 : byte & 0x0f
      pixels[i] = nibble * 17
    }
  }
  decodedCache.set(cacheKey, pixels)
  return pixels
}

function atlasGlyph(ch: string, atlas: RichAtlas): AtlasGlyph {
  return atlas[ch] ?? atlas[' ']
}

/** Width of a string in em units at the atlas advances. */
export function atlasTextWidthEm(
  text: string,
  atlas: RichAtlas = RICH_FONT_ATLAS_LIGHT
): number {
  return [...text].reduce((sum, ch) => sum + atlasGlyph(ch, atlas).a, 0)
}

function sampleGlyph(
  pixels: Uint8Array,
  glyph: AtlasGlyph,
  u: number,
  v: number
): number {
  // Bilinear sample at fractional atlas coordinates.
  const x = Math.max(0, Math.min(glyph.w - 1, u))
  const y = Math.max(0, Math.min(glyph.h - 1, v))
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const x1 = Math.min(glyph.w - 1, x0 + 1)
  const y1 = Math.min(glyph.h - 1, y0 + 1)
  const fx = x - x0
  const fy = y - y0
  const top = pixels[y0 * glyph.w + x0] * (1 - fx) + pixels[y0 * glyph.w + x1] * fx
  const bottom = pixels[y1 * glyph.w + x0] * (1 - fx) + pixels[y1 * glyph.w + x1] * fx
  return top * (1 - fy) + bottom * fy
}

// 0.6.35: 出力1ピクセルが覆うアトラス範囲の面積平均を取る。
// 従来の画素中心1点の双線形サンプリングでは、Lightアトラスを
// 小さい文字へ縮小したとき細い横画（Tue/ThuのT・FriのFの上棒）
// やiの茎がサンプル点の間へ落ち、切れたり薄暗く見えた。ウィ
// ジェットの曜日行だけに使い、プラグインと日付数字は従来の
// 双線形のまま（ピーク輝度と好評だった見え方を維持）。
// backend/rich-widget.mjs の sampleGlyphArea と一致させること。
function sampleGlyphArea(
  pixels: Uint8Array,
  glyph: AtlasGlyph,
  u0: number,
  v0: number,
  u1: number,
  v1: number
): number {
  const x0 = Math.max(0, Math.floor(u0))
  const x1 = Math.min(glyph.w - 1, Math.ceil(u1) - 1)
  const y0 = Math.max(0, Math.floor(v0))
  const y1 = Math.min(glyph.h - 1, Math.ceil(v1) - 1)
  let sum = 0
  let area = 0
  for (let y = y0; y <= y1; y++) {
    const wy = Math.min(v1, y + 1) - Math.max(v0, y)
    if (wy <= 0) continue
    for (let x = x0; x <= x1; x++) {
      const wx = Math.min(u1, x + 1) - Math.max(u0, x)
      if (wx <= 0) continue
      sum += pixels[y * glyph.w + x] * wx * wy
      area += wx * wy
    }
  }
  return area > 0 ? sum / area : 0
}

/**
 * Draw one line of atlas text into a grayscale framebuffer, centered on
 * centerX with the given baseline. intensity scales the ink (255 = full
 * white, lower = dimmer, used for weekends). With invert=true the ink
 * darkens instead (today's digit on its bright disc).
 */
export function drawAtlasTextLine(
  fb: Uint8Array,
  width: number,
  height: number,
  text: string,
  centerX: number,
  baselineY: number,
  fontSizePx: number,
  intensity = 255,
  invert = false,
  atlas: RichAtlas = RICH_FONT_ATLAS_LIGHT,
  areaSample = false
): void {
  const widthEm = atlasTextWidthEm(text, atlas)
  const scale = fontSizePx / ATLAS_SIZE
  let cursorX = centerX - (widthEm * fontSizePx) / 2

  for (const ch of text) {
    const glyph = atlasGlyph(ch, atlas)
    if (glyph.w > 0 && glyph.h > 0) {
      const pixels = decodeAtlasGlyph(ch, atlas)
      const destX = cursorX + glyph.x * scale
      const destY = baselineY - (glyph.h + glyph.y) * scale
      const destW = glyph.w * scale
      const destH = glyph.h * scale
      const startX = Math.max(0, Math.floor(destX))
      const endX = Math.min(width - 1, Math.ceil(destX + destW))
      const startY = Math.max(0, Math.floor(destY))
      const endY = Math.min(height - 1, Math.ceil(destY + destH))
      for (let y = startY; y <= endY; y++) {
        for (let x = startX; x <= endX; x++) {
          let sampled: number
          if (areaSample) {
            const u0 = (x - destX) / scale
            const v0 = (y - destY) / scale
            sampled = sampleGlyphArea(
              pixels, glyph, u0, v0, u0 + 1 / scale, v0 + 1 / scale
            )
          } else {
            const u = (x + 0.5 - destX) / scale - 0.5
            const v = (y + 0.5 - destY) / scale - 0.5
            if (u < -0.5 || v < -0.5 || u > glyph.w - 0.5 || v > glyph.h - 0.5) continue
            sampled = sampleGlyph(pixels, glyph, u, v)
          }
          const ink = Math.round((sampled * intensity) / 255)
          const index = y * width + x
          if (invert) {
            const value = 255 - ink
            if (value < fb[index]) fb[index] = value
          } else if (ink > fb[index]) {
            fb[index] = ink
          }
        }
      }
    }
    cursorX += glyph.a * fontSizePx
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function adler32(bytes: Uint8Array): number {
  let a = 1
  let b = 0
  for (const byte of bytes) {
    a = (a + byte) % 65521
    b = (b + a) % 65521
  }
  return ((b << 16) | a) >>> 0
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/** Encode an 8-bit grayscale framebuffer as PNG with stored DEFLATE blocks. */
export function encodeGrayscalePng(
  fb: Uint8Array,
  width: number,
  height: number
): Uint8Array {
  const raw = new Uint8Array(height * (width + 1))
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0 // filter: none
    raw.set(fb.subarray(y * width, (y + 1) * width), y * (width + 1) + 1)
  }

  const blocks: Uint8Array[] = []
  for (let offset = 0; offset < raw.length; offset += 65535) {
    const chunk = raw.subarray(offset, Math.min(raw.length, offset + 65535))
    const block = new Uint8Array(5 + chunk.length)
    block[0] = offset + chunk.length >= raw.length ? 1 : 0
    block[1] = chunk.length & 0xff
    block[2] = (chunk.length >>> 8) & 0xff
    const complement = 0xffff ^ chunk.length
    block[3] = complement & 0xff
    block[4] = (complement >>> 8) & 0xff
    block.set(chunk, 5)
    blocks.push(block)
  }
  const idat = new Uint8Array(
    2 + blocks.reduce((sum, block) => sum + block.length, 0) + 4
  )
  idat[0] = 0x78
  idat[1] = 0x01
  let cursor = 2
  for (const block of blocks) {
    idat.set(block, cursor)
    cursor += block.length
  }
  new DataView(idat.buffer).setUint32(cursor, adler32(raw))

  const ihdr = new Uint8Array(13)
  const ihdrView = new DataView(ihdr.buffer)
  ihdrView.setUint32(0, width)
  ihdrView.setUint32(4, height)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 0 // color type: grayscale

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const chunks = [
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array()),
  ]
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0))
  cursor = 0
  for (const chunk of chunks) {
    out.set(chunk, cursor)
    cursor += chunk.length
  }
  return out
}

export interface RichCalendarInput {
  year: number
  month: number
  /** Today in the selected time zone; highlighted only in its own month. */
  today: { year: number; month: number; day: number }
  language: Language
  weekStart: WeekStart
}

interface RichMetrics {
  atlas: RichAtlas
  width: number
  height: number
  columnPitch: number
  /** 年月行を画像内に描く場合のみ（プラグイン）。ウィジェットは
   * 年月をプレーンテキストで出すため未指定（0.6.34）。 */
  monthFontPx?: number
  monthBaselineY?: number
  weekdayFontPx: number
  weekdayFontPxJa: number
  weekdayBaselineY: number
  /** 曜日行を面積平均で描く（ウィジェットのみ、0.6.35）。 */
  weekdayAreaSample?: boolean
  firstRowTop: number
  rowHeight: number
  dayFontPx: number
  dayBaselineOffset: number
  /** 今日の角丸四角囲み。セル（列ピッチ×行高）内に収める。 */
  todayBoxHalfWidth: number
  todayBoxHalfHeight: number
  todayBoxRadius: number
}

const PLUGIN_METRICS: RichMetrics = {
  // 0.6.33: プラグインの数字が大きく太く見えた実機指摘で、
  // Lightアトラス＋一段小さい字へ（ウィジェットも0.6.34でLight）。
  atlas: RICH_FONT_ATLAS_LIGHT,
  width: RICH_CANVAS.width,
  height: RICH_CANVAS.height,
  columnPitch: RICH_CANVAS.columnPitch,
  monthFontPx: 22,
  monthBaselineY: 22,
  weekdayFontPx: 17,
  weekdayFontPxJa: 17,
  weekdayBaselineY: 50,
  firstRowTop: 56,
  rowHeight: 28,
  dayFontPx: 20,
  // 0.6.40: baseline20では数字インク（高さ15px）がマーカー内で
  // 上寄りだった（22日実測: インクy145-159、マーカーy142-165で
  // 上余白約1px・下余白約4px）。21.5へ下げて上下とも約2.5pxに
  // そろえた（ウィジェットは0.6.38調整済みで上下とも約3px）。
  dayBaselineOffset: 21.5,
  // セル46×28pxに対し角丸四角は36×22px・角半径5px。20pxの
  // 2桁数字（送り幅約22.9px）に対して左右約6.5pxの余白。
  todayBoxHalfWidth: 18,
  todayBoxHalfHeight: 11,
  todayBoxRadius: 5,
}

const WIDGET_METRICS: RichMetrics = {
  // 0.6.34: Regular→Lightでボールド感を下げ、年月行を画像から
  // 外してプレーンテキスト化した分、曜日＋6週へ全高200pxを
  // 配分した。旧: 年月20px（baseline20）・曜日baseline39・
  // 先頭行top48・行高25px。新: 曜日baseline22・先頭行top35・
  // 行高27px（6行で35+162=197px）。曜日→初週の日付baseline
  // 間隔は28→33px、行ピッチは25→27pxに広がった。
  atlas: RICH_FONT_ATLAS_LIGHT,
  width: RICH_WIDGET_CANVAS.width,
  height: RICH_WIDGET_CANVAS.height,
  columnPitch: RICH_WIDGET_CANVAS.columnPitch,
  // 英語曜日は最長Mon/Wedが約2.13emで、列ピッチ約28.6pxに
  // 収まるのは13pxまで。日本語1文字は15pxで収まる。
  weekdayFontPx: 13,
  weekdayFontPxJa: 15,
  weekdayBaselineY: 22,
  // 0.6.35: 13pxの細い横画が1点サンプリングで欠けたため面積平均。
  weekdayAreaSample: true,
  firstRowTop: 35,
  rowHeight: 27,
  dayFontPx: 20,
  // 0.6.38: baseline20では数字インク（高さ15px）の中心がセル
  // 中心より約1.5px上に寄っていたため21へ（インク中心が
  // セル・マーカー中心とほぼ一致）。
  dayBaselineOffset: 21,
  // セル約28.6×27pxに対し角丸四角は27×22px・角半径5px
  // （0.6.38で半幅13→13.5px。2桁数字との左右余白は
  // 約0.8〜1.8px→約1.3〜2.3px、セル端まで約0.8px）。
  todayBoxHalfWidth: 13.5,
  todayBoxHalfHeight: 11,
  todayBoxRadius: 5,
}

/** 週末の輝度（0-255）。150では実機でほぼ同輝度に見えたため100。 */
export const RICH_WEEKEND_INTENSITY = 100

/** 今日の角丸四角の輪郭（線幅約2px、アンチエイリアス付き）。 */
function drawTodayRoundedRect(
  fb: Uint8Array,
  width: number,
  height: number,
  centerX: number,
  centerY: number,
  halfWidth: number,
  halfHeight: number,
  radius: number
): void {
  const startX = Math.max(0, Math.floor(centerX - halfWidth - 2))
  const endX = Math.min(width - 1, Math.ceil(centerX + halfWidth + 2))
  const startY = Math.max(0, Math.floor(centerY - halfHeight - 2))
  const endY = Math.min(height - 1, Math.ceil(centerY + halfHeight + 2))
  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      // 角丸四角の符号付き距離（輪郭からの距離の絶対値で被覆率）。
      const qx = Math.abs(x + 0.5 - centerX) - (halfWidth - radius)
      const qy = Math.abs(y + 0.5 - centerY) - (halfHeight - radius)
      const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
      const inside = Math.min(Math.max(qx, qy), 0)
      const dist = Math.abs(outside + inside - radius)
      const coverage = Math.max(0, Math.min(1, 1.25 - dist))
      if (coverage <= 0) continue
      const index = y * width + x
      const value = Math.round(coverage * 255)
      if (value > fb[index]) fb[index] = value
    }
  }
}

function renderRichFramebuffer(
  input: RichCalendarInput,
  metrics: RichMetrics
): Uint8Array {
  const { width, height, columnPitch } = metrics
  const fb = new Uint8Array(width * height)
  const columnCenter = (columnIndex: number) =>
    columnIndex * columnPitch + columnPitch / 2

  // Month line (plugin only; the widget shows it as plain text
  // above the image since 0.6.34, so its metrics omit it).
  if (metrics.monthFontPx !== undefined && metrics.monthBaselineY !== undefined) {
    drawAtlasTextLine(
      fb, width, height,
      formatMonthLine(input.year, input.month, input.language),
      width / 2, metrics.monthBaselineY, metrics.monthFontPx,
      255, false, metrics.atlas
    )
  }

  // Weekday row; weekends dimmer. No rules (removed in 0.6.31).
  for (let columnIndex = 0; columnIndex < 7; columnIndex++) {
    const dow = (input.weekStart + columnIndex) % 7
    const weekend = dow === 0 || dow === 6
    drawAtlasTextLine(
      fb, width, height,
      weekdayLabel(dow, input.language),
      columnCenter(columnIndex), metrics.weekdayBaselineY,
      input.language === 'ja'
        ? metrics.weekdayFontPxJa
        : metrics.weekdayFontPx,
      weekend ? RICH_WEEKEND_INTENSITY : 255,
      false, metrics.atlas, metrics.weekdayAreaSample ?? false
    )
  }

  const daysInMonth = new Date(input.year, input.month, 0).getDate()
  const firstDay = new Date(input.year, input.month - 1, 1).getDay()
  const offset = (firstDay - input.weekStart + 7) % 7
  const isCurrentMonth =
    input.year === input.today.year && input.month === input.today.month

  for (let day = 1; day <= daysInMonth; day++) {
    const cell = offset + day - 1
    const columnIndex = cell % 7
    const row = Math.floor(cell / 7)
    const dow = (input.weekStart + columnIndex) % 7
    const weekend = dow === 0 || dow === 6
    const centerX = columnCenter(columnIndex)
    const rowTop = metrics.firstRowTop + row * metrics.rowHeight
    const baselineY = rowTop + metrics.dayBaselineOffset
    const isToday = isCurrentMonth && day === input.today.day
    if (isToday) {
      // Rounded-rectangle outline inside the cell, digit stays
      // bright (0.6.32; the wide ellipse looked odd on device).
      drawTodayRoundedRect(
        fb, width, height,
        centerX, rowTop + metrics.rowHeight / 2,
        metrics.todayBoxHalfWidth, metrics.todayBoxHalfHeight,
        metrics.todayBoxRadius
      )
    }
    drawAtlasTextLine(
      fb, width, height, String(day), centerX, baselineY,
      metrics.dayFontPx,
      isToday || !weekend ? 255 : RICH_WEEKEND_INTENSITY,
      false, metrics.atlas
    )
  }
  return fb
}

/**
 * Render the plugin month grid (month line, weekday row, six week
 * rows) into the 322x224 framebuffer. Weekend columns are dimmer and
 * today is boxed by a rounded-rectangle outline inside its cell. Row count
 * is always six so the layout never shifts between months.
 */
export function renderRichCalendarFramebuffer(
  input: RichCalendarInput
): Uint8Array {
  return renderRichFramebuffer(input, PLUGIN_METRICS)
}

/**
 * Render the widget month grid (weekday row and six week rows; the
 * month line is plain text above the image) into the 200x200
 * framebuffer. The
 * backend (backend/rich-widget.mjs) renders the identical image for
 * the widget response; tests pin the two to the same PNG bytes.
 */
export function renderRichWidgetFramebuffer(
  input: RichCalendarInput
): Uint8Array {
  return renderRichFramebuffer(input, WIDGET_METRICS)
}

function splitTiles(
  fb: Uint8Array,
  canvasWidth: number,
  tileWidth: number,
  tileHeight: number,
  originX: number,
  originY: number,
  firstContainerID: number,
  namePrefix: string
): RichTile[] {
  const tiles: RichTile[] = []
  for (let tileRow = 0; tileRow < 2; tileRow++) {
    for (let tileCol = 0; tileCol < 2; tileCol++) {
      const tile = new Uint8Array(tileWidth * tileHeight)
      for (let row = 0; row < tileHeight; row++) {
        const srcY = tileRow * tileHeight + row
        tile.set(
          fb.subarray(
            srcY * canvasWidth + tileCol * tileWidth,
            srcY * canvasWidth + (tileCol + 1) * tileWidth
          ),
          row * tileWidth
        )
      }
      const index = tileRow * 2 + tileCol
      tiles.push({
        containerID: firstContainerID + index,
        containerName: `${namePrefix}${index}`,
        xPosition: originX + tileCol * tileWidth,
        yPosition: originY + tileRow * tileHeight,
        width: tileWidth,
        height: tileHeight,
        png: encodeGrayscalePng(tile, tileWidth, tileHeight),
      })
    }
  }
  return tiles
}

/**
 * Split the plugin canvas into the four 161x112 tiles the plugin
 * image containers show. Tiles sit exactly adjacent so they
 * reassemble the one canvas; a seam may cross ink, as in Next Ride.
 */
export function renderRichCalendarTiles(input: RichCalendarInput): RichTile[] {
  const fb = renderRichCalendarFramebuffer(input)
  const { x, y, width, tileWidth, tileHeight } = RICH_CANVAS
  return splitTiles(fb, width, tileWidth, tileHeight, x, y, 3, 'rich')
}

/**
 * Split the widget canvas into the four 100x100 tiles the widget
 * image containers show (containerIDs/names match layout.json).
 * Positions here are the card view's; the expanded view declares the
 * same names at its own x offset and shares the binding.
 */
export function renderRichWidgetTiles(input: RichCalendarInput): RichTile[] {
  const fb = renderRichWidgetFramebuffer(input)
  const { width, tileWidth, tileHeight, cardX, cardY } = RICH_WIDGET_CANVAS
  return splitTiles(fb, width, tileWidth, tileHeight, cardX, cardY, 9, 'rich')
}
