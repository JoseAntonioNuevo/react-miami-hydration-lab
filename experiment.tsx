import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react'

type Destination = 'Explore' | 'Saved'
export type Commit = (part: 'header' | 'navigation', path: Destination) => void

export function experiment(fixed: boolean, commit: Commit) {
  const initial: Destination = 'Explore'
  let path: Destination = initial
  const listeners = new Set<() => void>()

  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }

  const getSnapshot = () => path
  const getServerSnapshot = fixed ? () => initial : getSnapshot
  const usePath = () => useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  function Header() {
    const current = usePath()
    useEffect(() => commit('header', current), [current])
    return <header>
      <h3>{current}</h3>
      <label>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="M15 15l6 6"/></svg>
        <input aria-label="Search all lists" type="search" placeholder="Type Miami" autoComplete="off"
          defaultValue="" spellCheck={false} maxLength={100}/>
      </label>
    </header>
  }

  function Navigation() {
    const current = usePath()
    useEffect(() => commit('navigation', current), [current])
    return <nav aria-label="Choose a list">{(['Explore','Saved'] as const).map(destination =>
      <button type="button" key={destination} aria-pressed={current === destination} onClick={() => {
        path = destination
        listeners.forEach(notify => notify())
      }}>
        {destination === 'Explore'
          ? <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M16 8l-2.5 5.5L8 16l2.5-5.5Z"/></svg>
          : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-5-7 5Z"/></svg>}
        {destination}
      </button>
    )}</nav>
  }

  let release!: () => void
  const pending = new Promise<{default: typeof Header}>(resolve => {
    release = () => resolve({default: Header})
  })
  const LateHeader = lazy(() => pending)
  function tree(server: boolean) {
    return <>
      <Suspense fallback={null}>{server ? <Header/> : <LateHeader/>}</Suspense>
      <Suspense fallback={null}><Navigation/></Suspense>
    </>
  }
  return {tree, release, getSnapshot}
}
