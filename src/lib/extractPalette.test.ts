import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extractPalette, inkFor } from './extractPalette.ts'

/** RGBA pixels from [colour, count] runs. */
function pixels(...runs: [[number, number, number], number][]): number[] {
  return runs.flatMap(([rgb, count]) => Array.from({ length: count }, () => [...rgb, 255]).flat())
}

test('leads with the accent, not the colour that covers the most canvas', () => {
  const palette = extractPalette(pixels([[60, 45, 30], 950], [[180, 30, 30], 50]))
  assert.equal(palette[0], '#b41e1e')
  assert.ok(palette.includes('#3c2d1e'))
})

test('orders everything after the accent light to dark', () => {
  const palette = extractPalette(
    pixels([[20, 20, 20], 100], [[200, 40, 40], 100], [[230, 230, 230], 100], [[120, 120, 120], 100]),
  )
  assert.deepEqual(palette, ['#c82828', '#e6e6e6', '#787878', '#141414'])
})

test('ignores specks too small to be a colour', () => {
  assert.deepEqual(extractPalette(pixels([[90, 90, 90], 999], [[0, 0, 255], 1])), ['#5a5a5a'])
})

test('returns fewer colours for a flat image and none for a transparent one', () => {
  assert.deepEqual(extractPalette(pixels([[10, 120, 130], 64])), ['#0a7882'])
  assert.deepEqual(extractPalette([0, 0, 0, 0]), [])
})

test('is capped, and the same image always gives the same palette', () => {
  const noisy = Array.from({ length: 1600 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i * 7919) % 256))
  const palette = extractPalette(noisy)
  assert.equal(palette.length, 6)
  assert.deepEqual(extractPalette(noisy), palette)
})

test('ink always clears 4.5:1 against its background', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  for (let v = 0; v < 256; v++) {
    const hex = `#${v.toString(16).padStart(2, '0').repeat(3)}`
    const l = luminance(hex)
    const contrast = inkFor(hex) === '#000' ? (l + 0.05) / 0.05 : 1.05 / (l + 0.05)
    assert.ok(contrast >= 4.5, `${hex}: ${contrast}`)
  }
})
