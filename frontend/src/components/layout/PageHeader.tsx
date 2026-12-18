import { useState, type ReactNode } from 'react'
import { PageHeaderContext, type PageHeader } from './pageHeaderContext'

export function PageHeaderProvider({ children }: { children: ReactNode }) {
  const [header, setHeader] = useState<PageHeader>({})
  return <PageHeaderContext.Provider value={{ header, setHeader }}>{children}</PageHeaderContext.Provider>
}
