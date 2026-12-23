import type { MouseEvent, ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { AccountMenu } from '../AccountMenu/AccountMenu'
import { useSession } from '../../hooks/useSession'
import { useLastBrowseSearch } from '../../hooks/useLastBrowseSearch'
import { rollBrowseSeed } from '../../hooks/useBrowseSeed'
import type { SearchParams } from '../../router'
import styles from './AppNav.module.scss'

interface AppNavProps {
  /**
   * The current page's own controls, laid out between the name and the account
   * links. The search box and filters belong to the browse route and unmount
   * when you leave it, so each page renders the header with whatever it needs.
   */
  children?: ReactNode
}

/** The app's only persistent chrome: one bar across the top of every page. */
export function AppNav({ children }: AppNavProps) {
  const { user, isSignedIn, label } = useSession()
  const browseSearch = useLastBrowseSearch()
  const location = useRouterState({ select: (state) => state.location })

  // Read straight off the location rather than off the remembered breadcrumb:
  // while you're on the wall the two agree, but the breadcrumb lags the URL by
  // an effect, and the whole question here is what the URL says *right now*.
  const isOnBrowse = location.pathname === '/'
  const currentBrowseSearch = isOnBrowse ? (location.search as SearchParams) : undefined
  const hasQuery = Boolean(currentBrowseSearch?.q)

  /**
   * The name is the way home, which means three things depending on where you
   * are:
   *
   * - From /lists, it carries the wall's last query back with it, so you land
   *   on the URL you left — the same results under the same scroll-restoration
   *   key, so you keep your place.
   * - Mid-search, it clears the query and drops you back into browsing. The
   *   filters survive: which museums and what kind of work you're looking at
   *   are settings, not part of the search you're backing out of.
   * - Already browsing, there's nothing to navigate to, so it refreshes
   *   instead — see handleHomeClick.
   */
  const homeSearch: SearchParams = isOnBrowse
    ? { ...currentBrowseSearch, q: undefined }
    : browseSearch

  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // Leave modified clicks to the browser: cmd/ctrl-click opens a new tab, and
    // a fresh wall in *this* one isn't what was asked for.
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    // Anywhere else the href is a real destination; let the Link do its job.
    if (!isOnBrowse || hasQuery) return

    event.preventDefault()
    // A new seed is a new wall — new lead museum, new browse terms, new depth.
    rollBrowseSeed()
    // The URL doesn't change, so the router won't scroll for us, and a refresh
    // that leaves you halfway down a wall you've never seen isn't one.
    window.scrollTo({ top: 0 })
  }

  return (
    <header className={styles.header}>
      <Link
        to="/"
        search={homeSearch}
        onClick={handleHomeClick}
        className={styles.name}
        aria-label="Art References, home"
      >
        Art References
      </Link>

      {children && <div className={styles.controls}>{children}</div>}

      <nav className={styles.links} aria-label="Main">
        {isSignedIn ? (
          <>
            <Link to="/lists" className={styles.link} activeProps={{ 'data-active': true }}>
              Lists
            </Link>
            <Link
              to="/profile"
              className={styles.account}
              aria-label={`Account: ${label}`}
              title={label}
            >
              {user?.pictureUrl ? (
                <img
                  className={styles.avatar}
                  src={user.pictureUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className={styles.avatarFallback} aria-hidden="true">
                  {label.slice(0, 1).toUpperCase()}
                </span>
              )}
            </Link>
          </>
        ) : (
          // isSignedIn is false while the session is still loading, so
          // AccountMenu's skeleton covers that moment.
          <AccountMenu />
        )}
      </nav>
    </header>
  )
}
