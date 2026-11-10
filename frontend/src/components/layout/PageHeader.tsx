import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/** What the current page puts in the TopBar: a real title (e.g. "Week of Oct 5") and status badges. */
export interface PageHeader {
  title?: ReactNode
  status?: ReactNode
  /** Before the title, e.g. a back arrow. */
  leading?: ReactNode
  /** Sticky action bar at the bottom of the page (e.g. Publish). */
  footer?: ReactNode
}

const Ctx = createContext<{ header: PageHeader; setHeader: (h: PageHeader) => void }>({ header: {}, setHeader: () => {} })

export function PageHeaderProvider({ children }: { children: ReactNode }) {
  const [header, setHeader] = useState<PageHeader>({})
  return <Ctx.Provider value={{ header, setHeader }}>{children}</Ctx.Provider>
}

export const usePageHeaderState = () => useContext(Ctx).header

/**
 * Set the TopBar title/status for this page; cleared when the page unmounts.
 * Pass `deps` for values that change (the header object itself is recreated every render).
 * Pass null to leave the header to a child view (e.g. Review a built week inside the Schedule page).
 */
export function usePageHeader(header: PageHeader | null, deps: unknown[]) {
  const { setHeader } = useContext(Ctx)
  useEffect(() => {
    if (!header) return
    setHeader(header)
    return () => setHeader({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
