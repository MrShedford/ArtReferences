import type { Artwork } from '../types/artwork'
import { fetchJson } from '../lib/fetchJson'
import { pLimit } from '../lib/pLimit'
import { getTypeFilter } from '../lib/artTypes'
import { PAGE_SIZE, type MuseumSource } from './types'

interface MetSearchResponse {
  /** Matches across every page, not just this one. */
  total: number
  /** null, not [], when the page is past the last result. */
  objectIDs: number[] | null
}

interface MetObjectResponse {
  objectID: number
  title: string
  artistDisplayName?: string
  objectDate?: string
  medium?: string
  department?: string
  primaryImage?: string
  primaryImageSmall?: string
  creditLine?: string
  isPublicDomain?: boolean
  objectURL?: string
}

const limit = pLimit(6)

export const metSource: MuseumSource = {
  id: 'met',
  label: 'The Metropolitan Museum of Art',

  async search(query, page, signal, type) {
    // The Met's search endpoint only returns IDs; the records come one by one
    // below. This is v1.1: v1 returned every match at once and was retired on
    // 2026-10-01. Only search moved — /v1/objects is still current.
    //
    // An empty query falls back to a broad term so browsing has something to show.
    const params = new URLSearchParams({
      q: query || 'art',
      hasImages: 'true',
      offset: String(page * PAGE_SIZE),
      limit: String(PAGE_SIZE),
    })
    const medium = type && getTypeFilter('met', type)
    if (medium) params.set('medium', medium)
    const url = `https://collectionapi.metmuseum.org/public/collection/v1.1/search?${params}`
    const searchJson = await fetchJson<MetSearchResponse>('met', url, {}, signal)
    const pageIds = searchJson.objectIDs ?? []
    if (pageIds.length === 0) return []

    const objects = await Promise.allSettled(
      pageIds.map((id) =>
        limit(() =>
          fetchJson<MetObjectResponse>(
            'met',
            `https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`,
            {},
            signal,
          ),
        ),
      ),
    )

    return objects
      .filter((r): r is PromiseFulfilledResult<MetObjectResponse> => r.status === 'fulfilled')
      .map((r) => r.value)
      // hasImages=true still returns some records with an empty image string.
      .filter((rec) => rec.primaryImageSmall)
      .map(
        (rec): Artwork => ({
          uid: `met:${rec.objectID}`,
          sourceId: 'met',
          sourceLabel: 'The Metropolitan Museum of Art',
          title: rec.title,
          artist: rec.artistDisplayName || undefined,
          date: rec.objectDate,
          medium: rec.medium,
          department: rec.department,
          thumbUrl: rec.primaryImageSmall!,
          fullUrl: rec.primaryImage || rec.primaryImageSmall,
          creditLine: rec.creditLine,
          isPublicDomain: rec.isPublicDomain,
          objectUrl: rec.objectURL,
        }),
      )
  },
}
