import { useCallback, useSyncExternalStore } from 'react'
import { inkFor } from '../lib/extractPalette'

interface PaletteEntry {
  colors: string[]
  /** Index into colors of the one the artwork is currently laid on. */
  selected: number
}

/**
 * Palettes by artwork uid. Module-level for the same reason as aspectRatios:
 * cards remount on every column-count change, and re-sampling would flash each
 * one back to grey. Being shared also keeps a card and its open Lightbox on the
 * same colour, whichever of them you change it from.
 */
const entries = new Map<string, PaletteEntry>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function write(uid: string, entry: PaletteEntry): void {
  entries.set(uid, entry)
  for (const listener of listeners) listener()
}

export function hasPalette(uid: string): boolean {
  return entries.has(uid)
}

export function setPalette(uid: string, colors: string[]): void {
  write(uid, { colors, selected: 0 })
}

/** Shown while the image loads, and for good if its pixels can't be read. */
const NEUTRAL_MAT = '#e4e4e4'
const NO_COLORS: string[] = []

export function usePalette(uid: string) {
  const entry = useSyncExternalStore(subscribe, () => entries.get(uid))

  const select = useCallback(
    (selected: number) => {
      const current = entries.get(uid)
      if (current) write(uid, { ...current, selected })
    },
    [uid],
  )

  const colors = entry?.colors ?? NO_COLORS
  const selected = entry?.selected ?? 0
  const mat = colors[selected] ?? NEUTRAL_MAT
  return { colors, selected, mat, ink: inkFor(mat), select }
}
