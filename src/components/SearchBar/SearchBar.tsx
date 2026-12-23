import styles from './SearchBar.module.scss'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
}

/**
 * Fully controlled. It used to mirror `value` into local draft state, which
 * was fine while the only writer was the parent's useState — but the query
 * now lives in the URL, so Back/forward can change it underneath the input
 * and a second copy of the value would go stale.
 */
export function SearchBar({ value, onChange }: SearchBarProps) {
  return (
    <input
      type="search"
      className={styles.input}
      placeholder="Search a subject, artist or title"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Search artworks across all museums"
    />
  )
}
