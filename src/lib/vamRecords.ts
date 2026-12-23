/**
 * Making the V&A's search results fit for a wall.
 *
 * The V&A catalogues every item in a series separately, and its search ranks by
 * how well the title matches. So "photograph" returns over 600 pieces in a row
 * all called "Guy Little Theatrical Photograph", and a wall of 24 is a wall of
 * the same thing. Separately, some records' only image isn't of the artwork.
 *
 * Found by probing the API in December 2026.
 */

export interface VamRecord {
  systemNumber: string
  accessionNumber?: string
  objectType?: string
  _primaryTitle?: string
  _primaryMaker?: { name?: string }
  _primaryDate?: string
  _primaryImageId?: string
  _images?: { _iiif_image_base_url?: string }
}

/** How many pieces with one title and maker may show before the rest are dropped. */
const PER_SERIES = 2

/**
 * True for records illustrated by a page of the museum's own photo albums: a
 * spread of small black-and-white prints, a different spread each time but all
 * alike on the wall. They have no better image to use instead.
 *
 * Nothing in the record says so. What gives them away is the image number: they
 * were photographed in two batches, and only for the paintings department,
 * whose accession numbers start "P.". Proper photographs of its miniatures and
 * paintings fall outside these ranges.
 */
export function isAlbumPage(record: VamRecord): boolean {
  return (
    /^P\./.test(record.accessionNumber ?? '') &&
    /^(2017(J[T-Z]|K[AB])|2019LX)/.test(record._primaryImageId ?? '')
  )
}

function normalize(text: string | undefined): string {
  return (text ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Drops album pages, records sharing another's image, and all but the first few
 * of any series, keeping the order otherwise.
 *
 * Untitled pieces are never a series: they have nothing in common but the gap.
 * That includes those titled with only what they are, like "Sculpture".
 * Nor is one the search asked for by name, so "guy little" still finds them all.
 * That takes more than one word, since "landscape" isn't asking for a series.
 */
export function dropRepeats(records: VamRecord[], query = ''): VamRecord[] {
  const wanted = normalize(query)
  const isNamed = wanted.includes(' ')
  const images = new Set<string>()
  const series = new Map<string, number>()

  return records.filter((record) => {
    if (isAlbumPage(record)) return false

    const image = record._primaryImageId
    if (image) {
      if (images.has(image)) return false
      images.add(image)
    }

    const title = normalize(record._primaryTitle)
    const isUntitled = !title || title === normalize(record.objectType)
    if (isUntitled || (isNamed && title.includes(wanted))) return true
    const key = `${title}|${normalize(record._primaryMaker?.name)}`
    const shown = series.get(key) ?? 0
    series.set(key, shown + 1)
    return shown < PER_SERIES
  })
}
