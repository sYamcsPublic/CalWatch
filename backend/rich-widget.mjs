// ウィジェット用リッチ表示のバックエンド生成（0.6.31）。
//
// ウィジェットのデータ取得はEvenアプリが行い、表示データは
// バックエンド応答で届くため、リッチ画像もここで生成して
// base64 PNGとして返す（公式ドキュメント: 画像はbase64で返し、
// アプリが変換して送る。欠落・不正な画像値は前回画像を消す）。
// 宣言（layout.jsonの画像コンテナ4個・各100×100px）はehpk同梱で、
// カード／タップ時全画面は同名コンテナ rich0〜rich3 で同じ
// bindingを共有するので、応答に載るタイルは4枚分だけ。
//
// 描画は src/rich-calendar.ts のウィジェット描画と同一でなければ
// ならない（同じアトラス backend/rich-font-atlas-data.mjs、同じ
// 配置・意匠: 罫線なし、週末は輝度100/255、今日はセル内の
// 角丸四角囲み。0.6.32）。
// テストでPNGバイト一致を固定する。生成はウィジェットの60秒
// 間隔の取得時だけで、毎秒生成にはならない。
// PNGは無圧縮DEFLATE（stored blocks）で、100×100タイル1枚
// 約10KB、base64で4枚約54KB。応答全体でも256KB上限以内
// （実測値はREADMEとテスト参照）。

import { ATLAS_SIZE, RICH_FONT_ATLAS } from './rich-font-atlas-data.mjs'

export const RICH_WIDGET_CANVAS = {
  width: 200,
  height: 200,
  tileWidth: 100,
  tileHeight: 100,
  columnPitch: 200 / 7,
}

// src/rich-calendar.ts の WIDGET_METRICS と一致させること。
const WIDGET_METRICS = {
  width: 200,
  height: 200,
  columnPitch: 200 / 7,
  monthFontPx: 20,
  monthBaselineY: 20,
  weekdayFontPx: 13,
  weekdayFontPxJa: 15,
  weekdayBaselineY: 39,
  firstRowTop: 48,
  rowHeight: 25,
  dayFontPx: 20,
  dayBaselineOffset: 19,
  todayBoxHalfWidth: 13,
  todayBoxHalfHeight: 11,
  todayBoxRadius: 5,
}

const decodedCache = new Map()

/** Decode one glyph: base64 -> RLE -> packed 4-bit -> 8-bit grayscale. */
function decodeAtlasGlyph(ch) {
  const cached = decodedCache.get(ch)
  if (cached) return cached
  const glyph = RICH_FONT_ATLAS[ch]
  const pixels = new Uint8Array(glyph ? glyph.w * glyph.h : 0)
  if (glyph && glyph.d) {
    const binary = atob(glyph.d)
    const packed = []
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
  decodedCache.set(ch, pixels)
  return pixels
}

function atlasGlyph(ch) {
  return RICH_FONT_ATLAS[ch] ?? RICH_FONT_ATLAS[' ']
}

function atlasTextWidthEm(text) {
  return [...text].reduce((sum, ch) => sum + atlasGlyph(ch).a, 0)
}

function sampleGlyph(pixels, glyph, u, v) {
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

function drawAtlasTextLine(
  fb, width, height, text, centerX, baselineY, fontSizePx, intensity = 255
) {
  const widthEm = atlasTextWidthEm(text)
  const scale = fontSizePx / ATLAS_SIZE
  let cursorX = centerX - (widthEm * fontSizePx) / 2
  for (const ch of text) {
    const glyph = atlasGlyph(ch)
    if (glyph.w > 0 && glyph.h > 0) {
      const pixels = decodeAtlasGlyph(ch)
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
          const u = (x + 0.5 - destX) / scale - 0.5
          const v = (y + 0.5 - destY) / scale - 0.5
          if (u < -0.5 || v < -0.5 || u > glyph.w - 0.5 || v > glyph.h - 0.5) continue
          const ink = Math.round((sampleGlyph(pixels, glyph, u, v) * intensity) / 255)
          const index = y * width + x
          if (ink > fb[index]) fb[index] = ink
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

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function adler32(bytes) {
  let a = 1
  let b = 0
  for (const byte of bytes) {
    a = (a + byte) % 65521
    b = (b + a) % 65521
  }
  return ((b << 16) | a) >>> 0
}

function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/** Encode an 8-bit grayscale framebuffer as PNG with stored DEFLATE blocks. */
export function encodeGrayscalePng(fb, width, height) {
  const raw = new Uint8Array(height * (width + 1))
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0 // filter: none
    raw.set(fb.subarray(y * width, (y + 1) * width), y * (width + 1) + 1)
  }
  const blocks = []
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

function bytesToBase64(bytes) {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

/** 週末の輝度（0-255）。src/rich-calendar.ts と一致させること。 */
export const RICH_WEEKEND_INTENSITY = 100

/** 今日の角丸四角の輪郭（線幅約2px、アンチエイリアス付き）。 */
function drawTodayRoundedRect(
  fb, width, height, centerX, centerY, halfWidth, halfHeight, radius
) {
  const startX = Math.max(0, Math.floor(centerX - halfWidth - 2))
  const endX = Math.min(width - 1, Math.ceil(centerX + halfWidth + 2))
  const startY = Math.max(0, Math.floor(centerY - halfHeight - 2))
  const endY = Math.min(height - 1, Math.ceil(centerY + halfHeight + 2))
  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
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

/**
 * Fully transparent 100x100 PNG tile (palette + tRNS, alpha 0).
 *
 * 0.6.32 fix: rich OFF used to return empty strings for rich0-rich3,
 * relying on the documented "missing/invalid image clears the
 * previous image" behaviour. On device the image area instead stayed
 * as an opaque cover over the middle text columns (the defaultData
 * rich sample / previous rich tiles were never cleared, and their
 * black background covers the plain text underneath). Returning an
 * explicit transparent image replaces whatever was there, so
 * ON -> OFF and OFF-from-start both show the plain text. Palette
 * encoding keeps the tile the same ~10KB as a grayscale tile
 * (stored DEFLATE), so the OFF response stays well under 256KB.
 */
export function encodeTransparentPng(width, height) {
  const raw = new Uint8Array(height * (width + 1)) // filter 0 + index 0
  const blocks = []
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
  ihdr[9] = 3 // color type: palette
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const chunks = [
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('PLTE', new Uint8Array([0, 0, 0])),
    pngChunk('tRNS', new Uint8Array([0])), // palette index 0: alpha 0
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

let transparentTilesCache = null

/** Four transparent base64 PNG tiles that clear rich0-rich3 (rich OFF). */
export function renderTransparentWidgetTilesBase64() {
  if (!transparentTilesCache) {
    const tile = bytesToBase64(
      encodeTransparentPng(RICH_WIDGET_CANVAS.tileWidth, RICH_WIDGET_CANVAS.tileHeight)
    )
    transparentTilesCache = [tile, tile, tile, tile]
  }
  return transparentTilesCache
}

/**
 * Render the widget month grid into the 200x200 framebuffer.
 * input: { year, month, today: {year, month, day}, language,
 *          weekStart, monthLine, weekdayLabels }
 * monthLine / weekdayLabels are formatted by the caller (worker.js /
 * server.cjs) so Wareki and language expressions stay in one place.
 */
export function renderRichWidgetFramebuffer(input) {
  const metrics = WIDGET_METRICS
  const { width, height, columnPitch } = metrics
  const fb = new Uint8Array(width * height)
  const columnCenter = (columnIndex) =>
    columnIndex * columnPitch + columnPitch / 2

  drawAtlasTextLine(
    fb, width, height, input.monthLine,
    width / 2, metrics.monthBaselineY, metrics.monthFontPx
  )

  // Weekday row; weekends dimmer. No rules (removed in 0.6.31).
  for (let columnIndex = 0; columnIndex < 7; columnIndex++) {
    const dow = (input.weekStart + columnIndex) % 7
    const weekend = dow === 0 || dow === 6
    drawAtlasTextLine(
      fb, width, height, input.weekdayLabels[dow],
      columnCenter(columnIndex), metrics.weekdayBaselineY,
      input.language === 'ja'
        ? metrics.weekdayFontPxJa
        : metrics.weekdayFontPx,
      weekend ? RICH_WEEKEND_INTENSITY : 255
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
      isToday || !weekend ? 255 : RICH_WEEKEND_INTENSITY
    )
  }
  return fb
}

/** Four 100x100 PNG tiles (bytes), in rich0..rich3 order. */
export function renderRichWidgetTilePngs(input) {
  const fb = renderRichWidgetFramebuffer(input)
  const { width, tileWidth, tileHeight } = RICH_WIDGET_CANVAS
  const tiles = []
  for (let tileRow = 0; tileRow < 2; tileRow++) {
    for (let tileCol = 0; tileCol < 2; tileCol++) {
      const tile = new Uint8Array(tileWidth * tileHeight)
      for (let row = 0; row < tileHeight; row++) {
        const srcY = tileRow * tileHeight + row
        tile.set(
          fb.subarray(
            srcY * width + tileCol * tileWidth,
            srcY * width + (tileCol + 1) * tileWidth
          ),
          row * tileWidth
        )
      }
      tiles.push(encodeGrayscalePng(tile, tileWidth, tileHeight))
    }
  }
  return tiles
}

/** Four base64 PNG tiles for the widget response (rich0..rich3). */
export function renderRichWidgetTilesBase64(input) {
  return renderRichWidgetTilePngs(input).map(bytesToBase64)
}
