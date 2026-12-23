import type { Artwork } from '../types/artwork'
import { fetchJson } from '../lib/fetchJson'
import { ART_TYPES, getTypeFilter, getTypeKeyword, withTypeKeyword } from '../lib/artTypes'
import { dropRepeats, type VamRecord } from '../lib/vamRecords'
import { PAGE_SIZE, type MuseumSource } from './types'

interface VamSearchResponse {
  records: VamRecord[]
}

/**
 * Results are fetched in blocks and tidied before being dealt out a wall page at
 * a time: one page's worth can be all one series, leaving nothing to show.
 */
const PAGES_PER_BLOCK = 4
const BLOCK_SIZE = PAGE_SIZE * PAGES_PER_BLOCK

/** How many blocks past the one asked for to look in when it's all repeats. */
const MAX_SKIP = 2

/**
 * Blocks already fetched, oldest first. Four wall pages come from each. It also
 * holds random blocks steady, which would otherwise come back different and
 * swap out the wall when React Query refreshes it.
 */
const blocks = new Map<string, VamRecord[]>()
const MAX_BLOCKS = 40

async function fetchBlock(params: URLSearchParams, signal: AbortSignal): Promise<VamRecord[]> {
  const url = `https://api.vam.ac.uk/v2/objects/search?${params}`
  const known = blocks.get(url)
  if (known) return known
  const { records } = await fetchJson<VamSearchResponse>('vam', url, {}, signal)
  blocks.set(url, records)
  if (blocks.size > MAX_BLOCKS) blocks.delete(blocks.keys().next().value!)
  return records
}

/**
 * The V&A object type a one-word search is really asking for, if any. Searching
 * the word itself ranks whatever has it in the title first, which for
 * "photograph" is hundreds of one series; asking for the type gives a spread.
 */
function broadObjectType(query: string): string | null {
  const word = query.trim().toLowerCase().replace(/s$/, '')
  const type = ART_TYPES.find(({ id }) => getTypeKeyword('vam', id) === word)
  return type ? getTypeFilter('vam', type.id) : null
}

export const vamSource: MuseumSource = {
  id: 'vam',
  label: 'Victoria and Albert Museum',

  async search(query, page, signal, type) {
    // V&A records a specific object type ("Vase", "Chair"), not a family, so
    // the fine-art types filter natively and the decorative ones fall back to
    // folding the word into q — there is no "Ceramics" to ask for.
    const objectType = type ? getTypeFilter('vam', type) : null
    const effectiveQuery = objectType ? query : withTypeKeyword('vam', query, type)

    const wanted = effectiveQuery || 'painting'
    const broadType = broadObjectType(wanted)
    const isBroad = broadType !== null && (!objectType || objectType === broadType)

    const paramsFor = (block: number) => {
      const params = new URLSearchParams({
        page: String(block + 1), // V&A pages are 1-indexed
        page_size: String(BLOCK_SIZE),
        images_exist: '1',
      })
      // `random` only has an effect when there's no q.
      if (isBroad) params.set('random', '1')
      else params.set('q', wanted)
      const type = isBroad ? broadType : objectType
      if (type) params.set('kw_object_type', type)
      return params
    }

    const block = Math.floor(page / PAGES_PER_BLOCK)
    let offset = (page % PAGES_PER_BLOCK) * PAGE_SIZE
    let records: VamRecord[] = []
    // An empty page reads as the end of the collection and stops the wall
    // scrolling, so move on rather than return one. The next page may then ask
    // for the same block, but the wall ignores anything it already has.
    for (let skip = 0; skip <= MAX_SKIP && records.length === 0; skip++) {
      const fetched = await fetchBlock(paramsFor(block + skip), signal)
      records = dropRepeats(fetched, query)
        .filter((rec) => rec._images?._iiif_image_base_url)
        .slice(offset, offset + PAGE_SIZE)
      offset = 0
      if (fetched.length < BLOCK_SIZE) break
    }

    return records
      .map((rec): Artwork => {
        const iiifBase = rec._images!._iiif_image_base_url!
        return {
          uid: `vam:${rec.systemNumber}`,
          sourceId: 'vam',
          sourceLabel: 'Victoria and Albert Museum',
          title: rec._primaryTitle || 'Untitled',
          artist: rec._primaryMaker?.name,
          date: rec._primaryDate,
          medium: rec.objectType,
          thumbUrl: `${iiifBase}full/!400,400/0/default.jpg`,
          fullUrl: `${iiifBase}full/!800,800/0/default.jpg`,
          objectUrl: `https://collections.vam.ac.uk/item/${rec.systemNumber}`,
        }
      })
  },
}
