#!/usr/bin/env python3
"""Regenerate src/rich-font-atlas-data.ts from OFL font files.

The atlas is pre-rendered once here; the plugin only blits the resulting
bitmaps, so no font file ships and nothing is fetched at runtime. Font
files are inputs only and are not copied into the repo.

Why not reuse the Next Ride Inter SemiBold atlas? That atlas only carries
digits and a few letters (its charset was trimmed for departure times), so
weekday/month names and Japanese weekday/era kanji are missing. This atlas
follows the same method (64px em, 4-bit grayscale, RLE + base64) with:

- Noto Sans Regular for digits and Latin letters
  (0.6.31: SemiBold looked too bold on device, so one weight lighter;
  Noto Sans CJK JP stays Regular, already the regular weight)
  (https://github.com/googlefonts/noto-fonts, OFL-1.1)
- Noto Sans CJK JP Regular for Japanese weekday/era kanji
  (https://github.com/notofonts/noto-cjk, OFL-1.1)

Licence texts live in licenses/. Usage (Pillow required):

  python3 scripts/generate-rich-font-atlas.py \
    --noto-sans NotoSans-Regular.ttf \
    --noto-cjk-jp NotoSansCJK-Regular.ttc

Plugin-only Light atlas (0.6.33: plugin digits looked too large and
too bold on device, while the widget card/expanded look was right,
so the plugin gets its own thinner atlas and the widget keeps
Regular; the backend copy is unused for Light, hence /tmp):

  python3 scripts/generate-rich-font-atlas.py \
    --noto-sans NotoSans-Light.ttf \
    --noto-cjk-jp NotoSansCJK-Regular.ttc \
    --latin-label "Noto Sans Light" \
    --out src/rich-font-atlas-light-data.ts \
    --out-backend /tmp/rich-font-atlas-light-data.mjs
"""

import argparse
import base64

from PIL import Image, ImageDraw, ImageFont

# Digits, weekday/month-name letters, space, and the Japanese weekday and
# era kanji the rich calendar can show (1980-2099: 昭和/平成/令和 + 元).
# Only the letters weekday (Sun-Sat) and month (Jan-Dec) names need.
LATIN_CHARSET = "0123456789 ADFJMNOSTWabcdeghilnoprtuvy"
KANJI_CHARSET = "日月火水木金土年令和平成昭元"
SIZE = 64  # atlas em size in px


def rle_encode(data: bytes) -> bytes:
    """PackBits-style: control <128 = literal run, >=128 = repeat run."""
    out = bytearray()
    i = 0
    while i < len(data):
        run = 1
        while i + run < len(data) and data[i + run] == data[i] and run < 128:
            run += 1
        if run >= 3:
            out += bytes([127 + run, data[i]])
            i += run
            continue
        start = i
        while i < len(data) and i - start < 128:
            r = 1
            while i + r < len(data) and data[i + r] == data[i] and r < 3:
                r += 1
            if r >= 3:
                break
            i += min(r, 128 - (i - start))
        out.append(i - start - 1)
        out += data[start:i]
    return bytes(out)


def render_glyphs(font, charset: str) -> dict:
    glyphs = {}
    for ch in charset:
        advance = font.getlength(ch) / SIZE
        img = Image.new("L", (220, 220), 0)
        ImageDraw.Draw(img).text((60, 150), ch, font=font, fill=255, anchor="ls")
        bbox = img.getbbox()
        if bbox is None:
            glyphs[ch] = {"a": round(advance, 4), "x": 0, "y": 0, "w": 0, "h": 0, "d": ""}
            continue
        pad = 2
        box = (
            max(0, bbox[0] - pad),
            max(0, bbox[1] - pad),
            min(220, bbox[2] + pad),
            min(220, bbox[3] + pad),
        )
        crop = img.crop(box)
        pixels = list(crop.getdata())
        packed = bytearray()
        for i in range(0, len(pixels), 2):
            hi = pixels[i] >> 4
            lo = (pixels[i + 1] >> 4) if i + 1 < len(pixels) else 0
            packed.append((hi << 4) | lo)
        glyphs[ch] = {
            "a": round(advance, 4),
            "x": box[0] - 60,
            "y": 150 - box[3],
            "w": crop.width,
            "h": crop.height,
            "d": base64.b64encode(rle_encode(bytes(packed))).decode(),
        }
    return glyphs


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--noto-sans", required=True)
    parser.add_argument("--noto-cjk-jp", required=True)
    parser.add_argument("--out", default="src/rich-font-atlas-data.ts")
    parser.add_argument(
        "--out-backend", default="backend/rich-font-atlas-data.mjs"
    )
    parser.add_argument(
        "--latin-label",
        default="Noto Sans Regular",
        help="Latin font name written into the generated header",
    )
    args = parser.parse_args()

    latin_font = ImageFont.truetype(args.noto_sans, SIZE)
    # Index 0 of the CJK TTC is Noto Sans CJK JP Regular.
    kanji_font = ImageFont.truetype(args.noto_cjk_jp, SIZE, index=0)
    glyphs = render_glyphs(latin_font, LATIN_CHARSET)
    glyphs.update(render_glyphs(kanji_font, KANJI_CHARSET))
    # Tabular digits: one shared advance (the widest digit), glyphs
    # recentered, so day numbers line up in their columns.
    tabular = max(glyphs[c]["a"] for c in "0123456789")
    for c in "0123456789":
        glyph = glyphs[c]
        glyph["x"] = round(glyph["x"] + (tabular - glyph["a"]) * SIZE / 2)
        glyph["a"] = tabular

    lines = [
        "/**",
        " * Pre-rendered glyph atlas data (generated, do not edit by hand).",
        " *",
        " * Glyphs were rendered once at generation time from OFL-licensed fonts:",
        f" * - {args.latin_label} (digits and Latin letters)",
        " * - Noto Sans CJK JP Regular (Japanese weekday/era kanji)",
        " * No font files are bundled and nothing is fetched at runtime; only",
        " * these small grayscale bitmaps ship. Licence texts live in licenses/.",
        " * Regenerate with scripts/generate-rich-font-atlas.py.",
        " *",
        " * Each glyph: a = advance (em), x = left bearing (atlas px),",
        " * y = baseline - crop bottom in atlas px (negative when the padded",
        " * crop extends below the baseline), w/h = bitmap size,",
        " * d = base64 of RLE-compressed 4-bit grayscale pixels (row-major).",
        " * Atlas em size is ATLAS_SIZE px.",
        " */",
        "",
        f"export const ATLAS_SIZE = {SIZE}",
        "",
        "export interface AtlasGlyph {",
        "  a: number",
        "  x: number",
        "  y: number",
        "  w: number",
        "  h: number",
        "  d: string",
        "}",
        "",
        "export const RICH_FONT_ATLAS: Record<string, AtlasGlyph> = {",
    ]
    for ch in LATIN_CHARSET + KANJI_CHARSET:
        g = glyphs[ch]
        lines.append(
            f'  "{ch}": {{ a: {g["a"]}, x: {g["x"]}, y: {g["y"]}, '
            f'w: {g["w"]}, h: {g["h"]}, d: \'{g["d"]}\' }},'
        )
    lines.append("}")
    lines.append("")
    with open(args.out, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(lines))
    print(f"wrote {args.out}: {len(glyphs)} glyphs")

    # The widget backend (backend/rich-widget.mjs) renders the same
    # atlas server-side, so emit the identical data as plain ESM.
    backend_lines = [
        "/**",
        " * Pre-rendered glyph atlas data (generated, do not edit by hand).",
        " * Identical to src/rich-font-atlas-data.ts; see that file and",
        " * scripts/generate-rich-font-atlas.py for provenance (OFL fonts:",
        " * Noto Sans Regular + Noto Sans CJK JP Regular; licence texts",
        " * live in licenses/).",
        " */",
        "",
        f"export const ATLAS_SIZE = {SIZE}",
        "",
        "export const RICH_FONT_ATLAS = {",
    ]
    for ch in LATIN_CHARSET + KANJI_CHARSET:
        g = glyphs[ch]
        backend_lines.append(
            f'  "{ch}": {{ a: {g["a"]}, x: {g["x"]}, y: {g["y"]}, '
            f'w: {g["w"]}, h: {g["h"]}, d: \'{g["d"]}\' }},'
        )
    backend_lines.append("}")
    backend_lines.append("")
    with open(args.out_backend, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(backend_lines))
    print(f"wrote {args.out_backend}: {len(glyphs)} glyphs")


if __name__ == "__main__":
    main()
