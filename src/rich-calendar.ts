// リッチ表示（0.6.30試作）: プラグインのカレンダー本体を画像で描く。
//
// 方式は Next Ride の知見を踏襲する: 事前レンダリングしたグリフ
// アトラス（rich-font-atlas-data.ts、OFLフォント由来）を実行時に
// ブリットしてグレースケールPNGを作る。フォントファイルも
// ネットワーク取得もない。Next Ride の Inter SemiBold アトラスは
// 数字と一部の文字だけ（出発時刻用に絞った文字集合）で曜日・月名・
// 日本語の漢字が無いため、同じ方式で Noto Sans SemiBold +
// Noto Sans CJK JP から生成し直した（scripts/generate-rich-font-atlas.py）。
//
// 範囲と上限（実測・設計メモは README「Rich calendar prototype」）:
// - 対象はプラグインのカレンダー本体だけ。ヘッダー（毎秒の時計）は
//   テキストのままで、画像化は月送り・設定変更・日付変更のときだけ。
//   毎秒の画像生成・送信はしない。
// - キャンバスはプレーン表示のグリッド領域と同じ 322×224px
//   （x=127, y=46）。プラグインの画像コンテナ上限 288×144px・4個に
//   収まるよう 161×112px のタイル4枚（2×2）に割る。
// - ウィジェット（カード／タップ時全画面）はプレーンのまま。
//   ウィジェット画像は最大100×100px×4個＝200×200pxまでで
//   322×224pxのグリッドを覆えず、静的レイアウトへ画像コンテナを
//   足すと既定OFFのプレーンモードの宣言まで変わるため。
// - PNGは無圧縮DEFLATE（stored blocks）で、タイル1枚あたり
//   約18KB、4枚で約72KB。月送り等のときだけ送る。

import { ATLAS_SIZE, RICH_FONT_ATLAS, type AtlasGlyph } from './rich-font-atlas-data.ts'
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

export interface RichTile {
  containerID: number
  containerName: string
  xPosition: number
  yPosition: number
  width: number
  height: number
  png: Uint8Array
}

const decodedCache = new Map<string, Uint8Array>()

/** Decode one glyph: base64 -> RLE -> packed 4-bit -> 8-bit grayscale. */
export function decodeAtlasGlyph(ch: string): Uint8Array {
  const cached = decodedCache.get(ch)
  if (cached) return cached
  const glyph = RICH_FONT_ATLAS[ch]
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
  decodedCache.set(ch, pixels)
  return pixels
}

function atlasGlyph(ch: string): AtlasGlyph {
  return RICH_FONT_ATLAS[ch] ?? RICH_FONT_ATLAS[' ']
}

/** Width of a string in em units at the atlas advances. */
export function atlasTextWidthEm(text: string): number {
  return [...text].reduce((sum, ch) => sum + atlasGlyph(ch).a, 0)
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
  invert = false
): void {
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

/**
 * Render the month grid (month line, weekday row, six week rows) into the
 * 322x224 framebuffer. Weekend columns are dimmer, today is a bright disc
 * with a dark digit, and faint rules separate the weekday row and columns.
 * Row count is always six so the layout never shifts between months.
 */
export function renderRichCalendarFramebuffer(
  input: RichCalendarInput
): Uint8Array {
  const { width, height, columnPitch } = RICH_CANVAS
  const fb = new Uint8Array(width * height)
  const columnCenter = (columnIndex: number) =>
    columnIndex * columnPitch + columnPitch / 2

  // Month line (same wording as the plain month line).
  drawAtlasTextLine(
    fb, width, height,
    formatMonthLine(input.year, input.month, input.language),
    width / 2, 24, 26
  )

  // Weekday row; weekends dimmer.
  for (let columnIndex = 0; columnIndex < 7; columnIndex++) {
    const dow = (input.weekStart + columnIndex) % 7
    const weekend = dow === 0 || dow === 6
    drawAtlasTextLine(
      fb, width, height,
      weekdayLabel(dow, input.language),
      columnCenter(columnIndex), 52, 20,
      weekend ? 150 : 255
    )
  }

  // Faint rules: under the weekday row and between columns.
  for (let x = 0; x < width; x++) fb[58 * width + x] = Math.max(fb[58 * width + x], 70)
  for (let columnIndex = 1; columnIndex < 7; columnIndex++) {
    const x = columnIndex * columnPitch
    for (let y = 58; y < height - 4; y++) {
      fb[y * width + x] = Math.max(fb[y * width + x], 36)
    }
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
    const rowTop = 56 + row * 28
    const baselineY = rowTop + 21
    if (isCurrentMonth && day === input.today.day) {
      // Bright disc with a dark digit, replacing the plain [day] brackets.
      const centerY = rowTop + 14
      const radius = 13
      for (let y = centerY - radius; y <= centerY + radius; y++) {
        for (let x = Math.floor(centerX - radius); x <= centerX + radius; x++) {
          const dx = x + 0.5 - centerX
          const dy = y + 0.5 - centerY
          if (dx * dx + dy * dy <= radius * radius) fb[y * width + x] = 255
        }
      }
      drawAtlasTextLine(
        fb, width, height, String(day), centerX, baselineY, 24, 255, true
      )
    } else {
      drawAtlasTextLine(
        fb, width, height, String(day), centerX, baselineY, 24,
        weekend ? 150 : 255
      )
    }
  }
  return fb
}

/**
 * Split the canvas into the four 161x112 tiles the plugin image
 * containers show. Tiles sit exactly adjacent so they reassemble the
 * one canvas; a seam may cross ink, as in Next Ride.
 */
export function renderRichCalendarTiles(input: RichCalendarInput): RichTile[] {
  const fb = renderRichCalendarFramebuffer(input)
  const { x, y, width, tileWidth, tileHeight } = RICH_CANVAS
  const tiles: RichTile[] = []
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
      const index = tileRow * 2 + tileCol
      tiles.push({
        containerID: 3 + index,
        containerName: `rich${index}`,
        xPosition: x + tileCol * tileWidth,
        yPosition: y + tileRow * tileHeight,
        width: tileWidth,
        height: tileHeight,
        png: encodeGrayscalePng(tile, tileWidth, tileHeight),
      })
    }
  }
  return tiles
}
