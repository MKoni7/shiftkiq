import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/** What the current page puts in the TopBar: a real title (e.g. "Week of Oct 5") and status badges. */
export interface PageHeader {
  title?: ReactNode
  status?: ReactNode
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
 */
export function usePageHeader(header: PageHeader, deps: unknown[]) {
  const { setHeader } = useContext(Ctx)
  useEffect(() => {
    setHeader(header)
    return () => setHeader({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
