import type { Artwork } from '../types/artwork'

/**
 * Museums that answer within this long of each other go up together, so the
 * wall opens on a mix and doesn't re-render once per museum.
 */
const GATHER_MS = 150

/**
 * How many pieces each museum may place while others are still being waited
 * for. Placing all 24 straight away would open the wall on a solid block of
 * whichever museum happens to be fastest.
 */
const EARLY_SHARE = 8

/** Once nothing new has arrived for this long, stop holding pieces back. */
const QUIET_MS = 1000

interface StreamOptions {
  signal: AbortSignal
  /** Called with everything placed so far, whenever that grows. */
  onProgress: (artworks: Artwork[]) => void
}

/**
 * Builds one page of the wall from several museums as they answer, instead of
 * waiting for the slowest. Resolves with the finished page once all have
 * settled; a museum that fails simply contributes nothing.
 *
 * Only ever appends. distributeIntoColumns relies on that to leave the cards
 * already on screen exactly where they are.
 */
export async function streamWallPage(
  searches: Promise<Artwork[]>[],
  { signal, onProgress }: StreamOptions,
): Promise<Artwork[]> {
  const arrived: Artwork[][] = searches.map(() => [])
  const placedFrom = searches.map(() => 0)
  const placed: Artwork[] = []

  // Round-robin, so the wall mixes museums rather than running through them.
  // Museums that answered earlier have already had their early rounds.
  const place = (share: number) => {
    const rounds = Math.min(share, Math.max(...arrived.map((artworks) => artworks.length)))
    for (let round = 0; round < rounds; round++) {
      arrived.forEach((artworks, i) => {
        if (placedFrom[i] !== round || round >= artworks.length) return
        placed.push(artworks[round])
        placedFrom[i]++
      })
    }
  }

  let reported = 0
  const report = () => {
    if (signal.aborted || placed.length === reported) return
    reported = placed.length
    onProgress([...placed])
  }

  let gather: ReturnType<typeof setTimeout> | undefined
  let quiet: ReturnType<typeof setTimeout> | undefined
  const stopTimers = () => {
    clearTimeout(gather)
    clearTimeout(quiet)
  }
  signal.addEventListener('abort', stopTimers)

  await Promise.allSettled(
    searches.map(async (search, i) => {
      arrived[i] = await search
      if (signal.aborted || arrived[i].length === 0) return
      gather ??= setTimeout(() => {
        gather = undefined
        place(EARLY_SHARE)
        report()
      }, GATHER_MS)
      clearTimeout(quiet)
      quiet = setTimeout(() => {
        place(Infinity)
        report()
      }, QUIET_MS)
    }),
  )

  stopTimers()
  signal.removeEventListener('abort', stopTimers)

  // No report for this one: the caller gets it as the return value.
  place(Infinity)
  return placed
}

/**
 * Puts a refetched page back in the order it was already showing, with anything
 * new at the end. Arrival order differs every time, so without this a
 * background refresh would reshuffle a wall someone is looking at.
 */
export function keepOrder(fresh: Artwork[], shown: Artwork[]): Artwork[] {
  const byUid = new Map(fresh.map((artwork) => [artwork.uid, artwork]))
  const kept: Artwork[] = []
  for (const { uid } of shown) {
    const artwork = byUid.get(uid)
    if (!artwork) continue
    kept.push(artwork)
    byUid.delete(uid)
  }
  return [...kept, ...byUid.values()]
}
