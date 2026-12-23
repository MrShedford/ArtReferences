import { inkFor } from '../../lib/extractPalette'
import styles from './Swatches.module.scss'

interface SwatchesProps {
  colors: string[]
  selected: number
  onSelect: (index: number) => void
  /** The artwork's title, for the accessible names. */
  title: string
  /**
   * `strip` is the band along the bottom of a card and labels only the colour
   * in use; `grid` is the Lightbox's, with room to label every one.
   */
  variant: 'strip' | 'grid'
}

/** An artwork's colours. Picking one lays the artwork on it. */
export function Swatches({ colors, selected, onSelect, title, variant }: SwatchesProps) {
  return (
    <div className={styles[variant]} role="group" aria-label={`Colours in ${title}`}>
      {colors.map((color, index) => (
        <button
          key={color}
          type="button"
          className={styles.swatch}
          style={{ background: color, color: inkFor(color) }}
          onClick={() => onSelect(index)}
          aria-pressed={index === selected}
          aria-label={`Show on ${color}`}
          title={color}
        >
          <span className={styles.label}>{color}</span>
        </button>
      ))}
    </div>
  )
}
