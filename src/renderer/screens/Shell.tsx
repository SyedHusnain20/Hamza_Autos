import { Fragment, useEffect, useRef, useState } from 'react'
import type { Status } from '../../shared/ipc'
import { ErrorBoundary } from '../ui'
import { BillsScreen } from './bills/BillsScreen'
import { DashboardScreen } from './DashboardScreen'
import { LedgerScreen } from './ledger/LedgerScreen'
import { ItemsScreen } from './items/ItemsScreen'
import { ReportsScreen } from './reports/ReportsScreen'
import { PartiesScreen } from './parties/PartiesScreen'
import { CounterScreen } from './sales/CounterScreen'
import { SettingsScreen } from './SettingsScreen'

// Each screen names the roadmap phase that builds it
const SCREENS = [
  ['dashboard', 'Dashboard', 9], ['customers', 'Customers', 7], ['suppliers', 'Suppliers', 6], ['counter', 'Counter sale', 0],
  ['items', 'Items', 5], ['bills', 'Bills', 0], ['ledger', 'Daily ledger', 9], ['reports', 'Reports', 11], ['settings', 'Settings', 0]
] as const

const current = () => SCREENS.find(([id]) => `#${id}` === location.hash.split('/')[0]) ?? SCREENS[0]

const ICONS: Record<string, string> = {
  dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  customers: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c0-4 4-6 8-6s8 2 8 6',
  suppliers: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 100-4M17 19a2 2 0 100-4',
  counter: 'M4 5h2l2 10h10l2-7H7M10 20h.1M17 20h.1',
  items: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
  bills: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  ledger: 'M5 4h14v16H5zM9 4v16M12 9h4M12 13h4',
  reports: 'M4 20h16M7 17v-6M12 17V5M17 17v-9',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4'
}
// A thin line before these keeps the menu in groups
const GROUP_STARTS = new Set<string>(['customers', 'items', 'ledger'])

export function Shell({ status, onChanged }: { status: Status; onChanged: () => void }) {
  const [screen, setScreen] = useState(current)
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const found = query ? SCREENS.filter(([, name]) => name.toLowerCase().includes(query.toLowerCase())) : []

  const open = (id: string) => {
    location.hash = id
    setQuery('')
    search.current?.blur()
  }

  useEffect(() => {
    const route = () => setScreen(current())
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('hashchange', route)
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('hashchange', route)
      window.removeEventListener('keydown', keys)
    }
  }, [])

  const [id, title, phase] = screen
  return (
    <div className="flex h-full">
      <nav className="flex w-52 shrink-0 flex-col overflow-auto bg-cover py-4 text-white">
        <p className="mb-4 px-4 text-xl font-semibold">{status.shopName}</p>
        {SCREENS.map(([key, name]) => (
          <Fragment key={key}>
            {GROUP_STARTS.has(key) && <hr className="mx-4 my-2 border-white/25" />}
            <a href={`#${key}`} aria-current={key === id ? 'page' : undefined}
              className={`ml-2 flex items-center gap-3 rounded-l-md px-3 py-2 ${key === id ? 'bg-paper font-semibold text-ink' : 'hover:bg-cover-deep'}`}>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[key]} /></svg>
              {name}
            </a>
          </Fragment>
        ))}
      </nav>
      <div className="flex min-w-0 grow flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-rule bg-white px-6 py-3">
          <h1 className="mr-auto text-2xl font-semibold">{title}</h1>
          <div className="relative w-80">
            <input ref={search} value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Go to screen"
              placeholder="Go to a screen (Ctrl+K)" className="w-full rounded border border-rule bg-white px-3 py-1.5"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && found[0]) open(found[0][0])
                if (e.key === 'Escape') setQuery('')
              }} />
            {found.length > 0 && (
              <ul className="absolute z-10 w-full border border-rule bg-white">
                {found.map(([key, name]) => <li key={key}><button className="w-full px-3 py-1.5 text-left hover:bg-rule" onClick={() => open(key)}>{name}</button></li>)}
              </ul>
            )}
          </div>
          <p className="text-sm">{status.lastBackup ? `Last backup ${status.lastBackup}` : 'No backup yet'}</p>
        </header>
        {status.backupWarning && <p role="alert" className="bg-amber-100 px-6 py-2">{status.backupWarning}</p>}
        <main className="grow overflow-auto p-6">
          <ErrorBoundary key={id}>
            {id === 'settings' ? <SettingsScreen onChanged={onChanged} />
              : id === 'items' ? <ItemsScreen />
              : id === 'suppliers' ? <PartiesScreen type="supplier" />
              : id === 'customers' ? <PartiesScreen type="customer" />
              : id === 'counter' ? <CounterScreen />
              : id === 'dashboard' ? <DashboardScreen />
              : id === 'reports' ? <ReportsScreen />
              : id === 'ledger' ? <LedgerScreen />
              : id === 'bills' ? <BillsScreen />
              : <p>This screen is built in Phase {phase}.</p>}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
