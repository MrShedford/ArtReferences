/**
 * Pull a handful of representative colours out of an artwork's pixels.
 *
 * A pure function over raw RGBA so it can run under node:test — everything that
 * touches the DOM lives in readPalette.ts.
 *
 * Averaging doesn't work on paintings: the mean of an oil portrait is always
 * brown. So this clusters in Lab, then picks clusters for being *distinct*, not
 * for being large — a red coat covering 3% of the canvas is what you'd remember
 * about it, and it's the colour a painter would go looking for.
 */

type Lab = [number, number, number]

interface Cluster {
  lab: Lab
  /** Fraction of the image it covers, 0–1. */
  share: number
}

const CLUSTER_COUNT = 14
const ITERATIONS = 8
/** Below this a cluster is JPEG noise or a signature, not a colour. */
const MIN_SHARE = 0.004

/**
 * Returns up to `size` hex colours. The first is the accent — the one the card
 * is laid on by default — and the rest run light to dark. Flat images yield
 * fewer; an image with no opaque pixels yields none.
 */
export function extractPalette(rgba: ArrayLike<number>, size = 6): string[] {
  const points: Lab[] = []
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue
    points.push(rgbToLab(rgba[i], rgba[i + 1], rgba[i + 2]))
  }
  if (points.length === 0) return []

  const clusters = cluster(points).filter((c) => c.share >= MIN_SHARE)

  // Share is raised to a small power so it breaks ties without deciding them.
  const accent = maxBy(clusters, (c) => Math.hypot(c.lab[1], c.lab[2]) * c.share ** 0.18)
  const picked = [accent]
  while (picked.length < size) {
    const remaining = clusters.filter((c) => !picked.includes(c))
    if (remaining.length === 0) break
    picked.push(
      maxBy(
        remaining,
        (c) => Math.min(...picked.map((p) => distance(c.lab, p.lab))) * c.share ** 0.15,
      ),
    )
  }

  const rest = picked.slice(1).sort((a, b) => b.lab[0] - a.lab[0])
  // Two clusters can land on the same 8-bit colour once rounded.
  return [...new Set([accent, ...rest].map((c) => labToHex(c.lab)))]
}

/** Black or white, whichever reads on `hex`. Always at least 4.5:1. */
export function inkFor(hex: string): '#000' | '#fff' {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16)))
  // 0.179 is where contrast against black and against white are equal.
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff'
}

/** k-means, seeded by farthest-point so the same image always gives the same palette. */
function cluster(points: Lab[]): Cluster[] {
  const centres: Lab[] = [points[0]]
  const nearest = points.map((p) => distance(p, points[0]))
  while (centres.length < CLUSTER_COUNT) {
    let farthest = 0
    for (let i = 1; i < points.length; i++) if (nearest[i] > nearest[farthest]) farthest = i
    // Fewer distinct colours than clusters.
    if (nearest[farthest] === 0) break
    const centre = points[farthest]
    centres.push(centre)
    for (let i = 0; i < points.length; i++) {
      nearest[i] = Math.min(nearest[i], distance(points[i], centre))
    }
  }

  let counts: number[] = []
  for (let iteration = 0; iteration < ITERATIONS; iteration++) {
    const sums = centres.map(() => [0, 0, 0])
    counts = centres.map(() => 0)
    for (const p of points) {
      let best = 0
      let bestDistance = Infinity
      for (let k = 0; k < centres.length; k++) {
        const d = distance(p, centres[k])
        if (d < bestDistance) {
          bestDistance = d
          best = k
        }
      }
      counts[best]++
      for (let axis = 0; axis < 3; axis++) sums[best][axis] += p[axis]
    }
    sums.forEach((sum, k) => {
      if (counts[k] > 0) centres[k] = sum.map((v) => v / counts[k]) as Lab
    })
  }

  return centres.map((lab, k) => ({ lab, share: counts[k] / points.length }))
}

/** Lightness counts for less than hue: two browns apart in value are one colour. */
function distance(a: Lab, b: Lab): number {
  return Math.hypot((a[0] - b[0]) * 0.6, (a[1] - b[1]) * 1.6, (a[2] - b[2]) * 1.6)
}

function maxBy<T>(items: T[], score: (item: T) => number): T {
  return items.reduce((best, item) => (score(item) > score(best) ? item : best))
}

function toLinear(channel: number): number {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function rgbToLab(r8: number, g8: number, b8: number): Lab {
  const [r, g, b] = [toLinear(r8), toLinear(g8), toLinear(b8)]
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (t * 24389) / 27 / 116 + 16 / 116)
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047)
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b)
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

function labToHex([l, a, b]: Lab): string {
  const fy = (l + 16) / 116
  const f = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : ((116 * t - 16) * 27) / 24389)
  const x = f(fy + a / 500) * 0.95047
  const y = f(fy)
  const z = f(fy - b / 200) * 1.08883
  return (
    '#' +
    [
      3.2406 * x - 1.5372 * y - 0.4986 * z,
      -0.9689 * x + 1.8758 * y + 0.0415 * z,
      0.0557 * x - 0.204 * y + 1.057 * z,
    ]
      .map((c) => {
        const clamped = Math.min(1, Math.max(0, c))
        const srgb = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * clamped ** (1 / 2.4) - 0.055
        return Math.round(srgb * 255)
          .toString(16)
          .padStart(2, '0')
      })
      .join('')
  )
}
