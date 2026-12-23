/**
 * Glyphs shared by more than one component: 24x24, currentColor, stroke-width 2,
 * sized by CSS. A handful of icons don't justify pulling in an icon library.
 *
 * Each is aria-hidden — the accessible name belongs on the control wrapping it.
 */

interface IconProps {
  className?: string
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className}>
      <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

export function BookmarkIcon({ className, filled }: IconProps & { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className}>
      <path
        d="M6 3h12v18l-6-4.5L6 21V3Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  )
}
