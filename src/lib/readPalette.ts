import { extractPalette } from './extractPalette'
import { pLimit } from './pLimit'

/**
 * Getting pixels out of a museum's image.
 *
 * A canvas can only be read back if the image was fetched with CORS and the
 * server allowed it. Most museum image servers do, so the wall requests its
 * thumbnails that way and samples the element it's already showing — no second
 * download. The ones that don't are handled two ways below.
 */

/**
 * Hosts whose pixels a browser can't rely on reading, which api/thumb.ts will
 * relay instead. Must match ALLOWED_HOSTS there.
 *
 * Cleveland sends no CORS headers at all. The Met is subtler: a one-off request
 * gets them, but from the live site every image was refused — so don't take a
 * passing header check as a reason to remove it.
 */
const PROXIED_HOSTS: ReadonlySet<string> = new Set([
  'openaccess-cdn.clevelandart.org',
  'images.metmuseum.org',
])

/** Hosts that turned a CORS request away this session, so the next card doesn't ask. */
const refusedHosts = new Set<string>()

/** Plenty for a palette, and small enough that sampling costs a few ms. */
const SAMPLE_SIZE = 40

function hostOf(url: string): string {
  try {
    return new URL(url, window.location.href).host
  } catch {
    return ''
  }
}

/** Whether to load this image with crossOrigin="anonymous". */
export function shouldRequestCors(url: string): boolean {
  const host = hostOf(url)
  return !PROXIED_HOSTS.has(host) && !refusedHosts.has(host)
}

/**
 * Only call this once the same image has loaded *without* CORS. A failed CORS
 * request on its own can't be told apart from a dead link, and writing off a
 * whole museum over one 404 would strip the colour from the rest of its cards.
 */
export function rememberCorsRefusal(url: string): void {
  refusedHosts.add(hostOf(url))
}

function sample(img: HTMLImageElement): string[] {
  const canvas = document.createElement('canvas')
  canvas.width = SAMPLE_SIZE
  canvas.height = SAMPLE_SIZE
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return []
  context.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
  // Throws a SecurityError if the canvas is tainted; callers treat that as
  // "no palette" rather than an error.
  return extractPalette(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data)
}

const limitProxy = pLimit(4)

/** Colours for a decoded wall image, or [] if this museum's pixels are out of reach. */
export async function readPalette(img: HTMLImageElement, url: string): Promise<string[]> {
  try {
    if (img.crossOrigin !== null) return sample(img)
    if (!PROXIED_HOSTS.has(hostOf(url))) return []

    return await limitProxy(async () => {
      const relayed = new Image()
      relayed.src = `/api/thumb?url=${encodeURIComponent(url)}`
      await relayed.decode()
      return sample(relayed)
    })
  } catch {
    return []
  }
}
