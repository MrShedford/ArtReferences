/**
 * Relays a museum thumbnail from our own origin so the browser can read its
 * pixels. The wall samples each artwork's colours on a canvas, and a canvas
 * can't be read back unless every response on the way to the image carried CORS
 * headers — which Cleveland's doesn't, and nor does the Met's redirect. The
 * visible image still loads straight from the museum; only the colour sampling
 * comes through here.
 *
 * Self-contained by design; see the note at the top of api/museum.ts.
 */

/**
 * Exact hosts, never a suffix match: this fetches a caller-supplied URL, so the
 * list is the only thing stopping it being an open proxy. Covers everything in
 * PROXIED_HOSTS in src/lib/readPalette.ts, plus wherever those redirect to.
 */
const ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'openaccess-cdn.clevelandart.org',
  'images.metmuseum.org',
  // Where images.metmuseum.org redirects.
  'images2.metmuseum.org',
])

/** Raster only. An SVG served from our origin could carry script. */
const ALLOWED_TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp'])

const MAX_BYTES = 4_000_000
const UPSTREAM_TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 2

function fail(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

/** `host` rather than `hostname`, so a non-default port is refused too. */
function isAllowed(url: URL): boolean {
  return url.protocol === 'https:' && ALLOWED_HOSTS.has(url.host)
}

/**
 * Follows redirects by hand so each hop is held to the allowlist. Left to
 * fetch, one redirect would be enough to walk this function off the list.
 */
async function fetchAllowed(url: URL): Promise<Response> {
  const signal = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
  let target = url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isAllowed(target)) throw new Error('Redirected off the allowlist')
    const response = await fetch(`https://${target.host}${target.pathname}${target.search}`, {
      redirect: 'manual',
      signal,
    })
    const location = response.headers.get('Location')
    if (response.status < 300 || response.status >= 400 || location === null) return response
    target = new URL(location, target)
  }
  throw new Error('Too many redirects')
}

export async function GET(request: Request): Promise<Response> {
  const raw = new URL(request.url).searchParams.get('url')

  let target: URL
  try {
    target = new URL(raw ?? '')
  } catch {
    return fail('Missing or malformed url', 400)
  }
  if (!isAllowed(target)) return fail('That host is not relayed', 400)

  let upstream: Response
  try {
    upstream = await fetchAllowed(target)
  } catch {
    return fail('Image request failed', 502)
  }
  if (!upstream.ok) return fail(`HTTP ${upstream.status} from the museum`, 502)

  const type = (upstream.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase()
  if (!ALLOWED_TYPES.has(type)) return fail('Not an image', 502)
  if (Number(upstream.headers.get('Content-Length') ?? 0) > MAX_BYTES) {
    return fail('Image too large', 502)
  }

  const body = await upstream.arrayBuffer()
  // Checked again on the real size: Content-Length is optional.
  if (body.byteLength > MAX_BYTES) return fail('Image too large', 502)

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      // An artwork's photograph effectively never changes at a given URL.
      'Cache-Control': 'public, max-age=86400, s-maxage=2592000',
    },
  })
}
