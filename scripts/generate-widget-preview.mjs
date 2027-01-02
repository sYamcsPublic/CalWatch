// Regenerates the widget preview sample (manifest defaultData) with
// the same backend rendering path as the live api=3 response
// (backend/rich-widget.mjs), so the Even app preview shows the
// current rich calendar instead of only the month text. The sample
// date is fixed (Mon, 28 Dec 2026 16:24, English, Sunday week
// start) and carries no personal data. Run after changing the
// widget rendering, then commit the updated manifest:
//   node scripts/generate-widget-preview.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { renderRichWidgetTilesBase64 } from '../backend/rich-widget.mjs'

const manifestPath = new URL('../public/widget/manifest.json', import.meta.url)
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const tiles = renderRichWidgetTilesBase64({
  year: 2026,
  month: 12,
  today: { year: 2026, month: 12, day: 28 },
  language: 'en',
  weekStart: 0,
  weekdayLabels: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
})
for (let i = 0; i < 4; i++) {
  manifest.defaultData.response[`rich${i}`] = tiles[i]
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
console.log('defaultData preview tiles regenerated (Dec 2026 sample)')
