import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Artwork } from '../../types/artwork'
import { getAspectRatio, rememberAspectRatio } from '../../lib/aspectRatios'
import { preloadImage } from '../../lib/imagePreload'
import { readPalette, rememberCorsRefusal, shouldRequestCors } from '../../lib/readPalette'
import { hasPalette, setPalette, usePalette } from '../../hooks/usePalette'
import { SaveButton } from '../SaveButton/SaveButton'
import { Swatches } from '../Swatches/Swatches'
import styles from './ArtworkCard.module.scss'

interface ArtworkCardProps {
  artwork: Artwork
  onOpen: (artwork: Artwork) => void
}

/**
 * How long a pointer has to rest on a card before we treat it as intent to
 * open. Without a threshold, sweeping the mouse across the wall would fire a
 * full-resolution request for every card it crossed.
 */
const HOVER_INTENT_MS = 120

export function ArtworkCard({ artwork, onOpen }: ArtworkCardProps) {
  // Always reserve space. A known ratio is exact; otherwise a portrait-ish
  // placeholder holds the slot until the image decodes and reports its own.
  // Previously this was left undefined, so the card was 0px tall until load.
  const [ratio, setRatio] = useState<number>(() => getAspectRatio(artwork))

  const { colors, selected, mat, ink, select } = usePalette(artwork.uid)

  // Asking for CORS is what lets the loaded image be sampled for its colours,
  // but a server that doesn't support it fails the whole request — so on error
  // drop the ask and load the picture the ordinary way.
  const [cors, setCors] = useState(() => shouldRequestCors(artwork.thumbUrl))
  const corsFailed = useRef(false)

  const handleLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget
    const actual = rememberAspectRatio(artwork.uid, img.naturalWidth, img.naturalHeight)
    if (actual !== undefined) setRatio(actual)

    if (corsFailed.current) rememberCorsRefusal(artwork.thumbUrl)
    if (hasPalette(artwork.uid)) return
    void readPalette(img, artwork.thumbUrl).then((found) => {
      if (found.length > 0) setPalette(artwork.uid, found)
    })
  }

  const handleError = () => {
    if (!cors) return
    corsFailed.current = true
    setCors(false)
  }

  // The Lightbox loads a larger variant than this card does, so opening is
  // otherwise always a cold fetch. Start it as soon as intent is clear.
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const cancelHoverIntent = () => {
    clearTimeout(hoverTimer.current)
    hoverTimer.current = undefined
  }

  const preloadNow = () => {
    cancelHoverIntent()
    preloadImage(artwork.fullUrl)
  }

  // A card can unmount mid-dwell — the wall reflows on column-count changes and
  // filter toggles — so the timer has to be cleaned up rather than left to fire.
  useEffect(() => cancelHoverIntent, [])

  // The root used to be the <button> itself. It can't be: HTML forbids nesting
  // interactive content inside a button, so the Save control had nowhere legal
  // to go. Making it a sibling also means its clicks never reach the open
  // handler, so nothing here needs stopPropagation.
  return (
    <article
      className={styles.card}
      style={{ '--mat': mat, '--ink': ink } as CSSProperties}
    >
      <button
        type="button"
        className={styles.openButton}
        onClick={() => onOpen(artwork)}
        onPointerEnter={() => {
          cancelHoverIntent()
          hoverTimer.current = setTimeout(preloadNow, HOVER_INTENT_MS)
        }}
        onPointerLeave={cancelHoverIntent}
        // Covers touch, which never hovers, and still buys the
        // pointerdown -> click -> render gap on a fast mouse click.
        onPointerDown={preloadNow}
        onFocus={preloadNow}
        aria-label={`${artwork.title}${artwork.artist ? `, ${artwork.artist}` : ''} — ${artwork.sourceLabel}`}
      >
        <div
          className={styles.imageWrap}
          style={{
            aspectRatio: String(ratio),
            backgroundImage: artwork.blurDataUrl ? `url(${artwork.blurDataUrl})` : undefined,
          }}
        >
          <img
            // Remounted rather than updated, so the retry is a clean request.
            key={cors ? 'cors' : 'plain'}
            crossOrigin={cors ? 'anonymous' : undefined}
            src={artwork.thumbUrl}
            alt={artwork.alt || artwork.title}
            loading="lazy"
            decoding="async"
            className={styles.image}
            onLoad={handleLoad}
            onError={handleError}
          />
        </div>
        <span className={styles.caption}>
          {artwork.artist && <span className={styles.artist}>{artwork.artist}</span>}
          <span className={styles.title}>{artwork.title}</span>
        </span>
      </button>

      <div className={styles.actions}>
        <SaveButton artwork={artwork} />
      </div>

      <Swatches
        variant="strip"
        colors={colors}
        selected={selected}
        onSelect={select}
        title={artwork.title}
      />
    </article>
  )
}
