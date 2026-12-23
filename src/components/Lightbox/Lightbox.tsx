import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Artwork } from '../../types/artwork'
import { getAspectRatio } from '../../lib/aspectRatios'
import { usePalette } from '../../hooks/usePalette'
import { SaveButton } from '../SaveButton/SaveButton'
import { Swatches } from '../Swatches/Swatches'
import styles from './Lightbox.module.scss'

interface LightboxProps {
  artwork: Artwork
  onClose: () => void
}

export function Lightbox({ artwork, onClose }: LightboxProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)

  // The same entry the card uses, so it opens on whichever colour the card was
  // showing and a change made here is still there when you close it.
  const { colors, selected, mat, ink, select } = usePalette(artwork.uid)

  // The wall's thumbnail is a guaranteed cache hit — the user was just looking
  // at it — but fullUrl is a *different* URL for 9 of 10 sources, so it always
  // starts cold. Show the thumb straight away against a box whose shape is
  // already known, and cross-fade once the real image arrives.
  const ratio = getAspectRatio(artwork)
  // Nothing better to load: Wikimedia, plus any record whose adapter fell back
  // to the thumb. One layer, and it carries the real alt text.
  const fullSrc = artwork.fullUrl && artwork.fullUrl !== artwork.thumbUrl ? artwork.fullUrl : null
  const [fullStatus, setFullStatus] = useState<'pending' | 'loaded' | 'failed'>('pending')

  // Blur the thumb only while a bigger image is genuinely on its way. If there
  // is none, or the fetch failed, the thumb is the artwork and must be sharp —
  // an unconditional blur here left Wikimedia (and every adapter fallback)
  // permanently out of focus.
  const showingPlaceholder = fullSrc !== null && fullStatus === 'pending'
  const thumbIsPrimary = fullSrc === null || fullStatus === 'failed'

  // A cached full image can finish decoding before React attaches onLoad, which
  // would strand it at opacity 0. Reopening the same artwork hits this every
  // time, so the ref has to check for itself rather than trust the event.
  // complete with a zero natural width means it resolved to nothing — a dead
  // fullUrl, which these APIs hand out often enough to matter.
  const markIfComplete = useCallback((node: HTMLImageElement | null) => {
    if (!node?.complete) return
    setFullStatus(node.naturalWidth > 0 ? 'loaded' : 'failed')
  }, [])

  useEffect(() => {
    closeButtonRef.current?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // The save menu closes itself on Escape. Both listeners sit on document
      // and this one is attached first, so it has to stand aside.
      if (dialogRef.current?.querySelector('[data-open="true"]')) return
      onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div
      ref={dialogRef}
      className={styles.dialog}
      role="dialog"
      aria-modal="true"
      aria-label={artwork.title}
      style={{ '--mat': mat, '--ink': ink, '--artwork-ratio': ratio } as CSSProperties}
      // Anywhere on the bare mat closes it, the way the backdrop used to.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={styles.frame}>
        <img
          className={styles.thumb}
          src={artwork.thumbUrl}
          alt={thumbIsPrimary ? artwork.alt || artwork.title : ''}
          aria-hidden={thumbIsPrimary ? undefined : true}
          data-placeholder={showingPlaceholder}
        />
        {fullSrc && fullStatus !== 'failed' && (
          <img
            className={styles.full}
            src={fullSrc}
            alt={artwork.alt || artwork.title}
            data-loaded={fullStatus === 'loaded'}
            ref={markIfComplete}
            onLoad={() => setFullStatus('loaded')}
            onError={() => setFullStatus('failed')}
          />
        )}
      </div>

      <div className={styles.info}>
        <h2 className={styles.title}>{artwork.title}</h2>
        {artwork.artist && <p className={styles.artist}>{artwork.artist}</p>}

        <div className={styles.actions}>
          <SaveButton artwork={artwork} labelled />
          <button
            ref={closeButtonRef}
            type="button"
            className={styles.closeButton}
            onClick={onClose}
          >
            Back to wall
          </button>
        </div>

        {colors.length > 0 && (
          <Swatches
            variant="grid"
            colors={colors}
            selected={selected}
            onSelect={select}
            title={artwork.title}
          />
        )}

        <dl className={styles.meta}>
          {artwork.date && (
            <>
              <dt>Date</dt>
              <dd>{artwork.date}</dd>
            </>
          )}
          {artwork.medium && (
            <>
              <dt>Medium</dt>
              <dd>{artwork.medium}</dd>
            </>
          )}
          {artwork.department && (
            <>
              <dt>Department</dt>
              <dd>{artwork.department}</dd>
            </>
          )}
          {artwork.creditLine && (
            <>
              <dt>Credit</dt>
              <dd>{artwork.creditLine}</dd>
            </>
          )}
          <dt>Source</dt>
          <dd>{artwork.sourceLabel}</dd>
        </dl>

        {artwork.objectUrl && (
          <a
            href={artwork.objectUrl}
            target="_blank"
            rel="noreferrer"
            className={styles.link}
          >
            View at {artwork.sourceLabel}
          </a>
        )}
      </div>
    </div>
  )
}
