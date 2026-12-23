import type { ReactNode } from 'react'
import styles from './RootLayout.module.scss'

/**
 * The app shell. Deliberately thin: each page renders its own AppNav, because
 * the browse page puts its search box and filters inside the header and the
 * others don't.
 */
export function RootLayout({ children }: { children: ReactNode }) {
  return <div className={styles.app}>{children}</div>
}
