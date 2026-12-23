/**
 * Relays a museum thumbnail from our own origin so the browser can read its
 * pixels. The wall samples each artwork's colours on a canvas, and a canvas
 * can't be read back unless the image came with CORS headers — which
 * Cleveland's image server doesn't send, and the Met's doesn't reliably. The visible image still loads straight
 * from the museum; only the colour sampling comes through here.
 *
 * Self-contained by design; see the note at the top of api/museum.ts.
 */

/**
 * Exact hosts, never a suffix match: this fetches a caller-supplied URL, so the
 * list is the only thing stopping it being an open proxy. Must match
 * PROXIED_HOSTS in src/lib/readPalette.ts.
 */
const ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'openaccess-cdn.clevelandart.org',
  'images.metmuseum.org',
])

/** Raster only. An SVG served from our origin could carry script. */
const ALLOWED_TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp'])

const MAX_BYTES = 4_000_000
const UPSTREAM_TIMEOUT_MS = 10_000

function fail(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

export async function GET(request: Request): Promise<Response> {
  const raw = new URL(request.url).searchParams.get('url')

  let target: URL
  try {
    target = new URL(raw ?? '')
  } catch {
    return fail('Missing or malformed url', 400)
  }
  // `host` rather than `hostname`, so a non-default port is refused too.
  if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.host)) {
    return fail('That host is not relayed', 400)
  }

  let upstream: Response
  try {
    upstream = await fetch(`https://${target.host}${target.pathname}${target.search}`, {
      // Following a redirect would leave the allowlist behind.
      redirect: 'error',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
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
