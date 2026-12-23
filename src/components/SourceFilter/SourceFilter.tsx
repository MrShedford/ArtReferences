import { useCallback } from 'react'
import type { SourceId } from '../../types/artwork'
import { allSources, isSourceAvailable } from '../../sources'
import { ChevronDownIcon } from '../icons/Icons'
import { useDismissable } from '../../hooks/useDismissable'
import styles from './SourceFilter.module.scss'

interface SourceFilterProps {
  enabledSourceIds: Set<SourceId>
  /** Key-gated sources the server has a key for — from /api/config. */
  configuredSourceIds: Set<SourceId>
  onToggle: (id: SourceId) => void
  /**
   * Controlled by SearchPage rather than held here: this dropdown sits beside
   * TypeFilter, and two independently-open menus would overlap.
   */
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SourceFilter({
  enabledSourceIds,
  configuredSourceIds,
  onToggle,
  open,
  onOpenChange,
}: SourceFilterProps) {
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  const dropdownRef = useDismissable<HTMLDivElement>(open, close)

  const availableSources = allSources.filter((source) =>
    isSourceAvailable(source, configuredSourceIds),
  )
  // Counted over what's available, not over enabledSourceIds: "all" includes
  // key-gated museums this deployment can't serve, which aren't in the menu.
  const enabledCount = availableSources.filter((s) => enabledSourceIds.has(s.id)).length

  return (
    <div className={styles.dropdown} ref={dropdownRef}>
      <button
        type="button"
        className={styles.trigger}
        onClick={() => onOpenChange(!open)}
        aria-haspopup="true"
        aria-expanded={open}
      >
        {museumsLabel(enabledCount, availableSources.length)}
        <ChevronDownIcon className={styles.arrow} />
      </button>

      {open && (
        <div className={styles.menu} role="menu">
          {availableSources.map((source) => (
            <label key={source.id} className={styles.option}>
              <input
                type="checkbox"
                checked={enabledSourceIds.has(source.id)}
                onChange={() => onToggle(source.id)}
              />
              <span>{source.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

function museumsLabel(enabled: number, available: number): string {
  if (enabled === 0) return 'No museums'
  if (enabled === available) return `All ${available} museums`
  return enabled === 1 ? '1 museum' : `${enabled} museums`
}
