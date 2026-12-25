import { useEffect, useRef, useState } from 'react'
import type { Status } from '../../shared/ipc'
import { ErrorBoundary } from '../ui'
import { DashboardScreen } from './DashboardScreen'
import { ExpensesScreen } from './expenses/ExpensesScreen'
import { LedgerScreen } from './ledger/LedgerScreen'
import { ItemsScreen } from './items/ItemsScreen'
import { PurchasesScreen } from './purchases/PurchasesScreen'
import { PartiesScreen } from './parties/PartiesScreen'
import { PaymentsScreen } from './payments/PaymentsScreen'
import { SalesScreen } from './sales/SalesScreen'
import { SettingsScreen } from './SettingsScreen'

// Each screen names the roadmap phase that builds it
const SCREENS = [
  ['dashboard', 'Dashboard', 9], ['sales', 'Sales', 7], ['purchases', 'Purchases', 6], ['items', 'Items', 5],
  ['customers', 'Customers', 7], ['suppliers', 'Suppliers', 6], ['payments', 'Payments', 8], ['expenses', 'Expenses', 9],
  ['ledger', 'Daily ledger', 9], ['reports', 'Reports', 11], ['settings', 'Settings', 0]
] as const

const current = () => SCREENS.find(([id]) => `#${id}` === location.hash) ?? SCREENS[0]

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
          <a key={key} href={`#${key}`} aria-current={key === id ? 'page' : undefined}
            className={`px-4 py-2 ${key === id ? 'bg-paper font-semibold text-ink' : 'hover:bg-cover-deep'}`}>{name}</a>
        ))}
      </nav>
      <div className="flex min-w-0 grow flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-rule px-6 py-3">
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
          <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
          <ErrorBoundary key={id}>
            {id === 'settings' ? <SettingsScreen onChanged={onChanged} />
              : id === 'items' ? <ItemsScreen />
              : id === 'purchases' ? <PurchasesScreen />
              : id === 'suppliers' ? <PartiesScreen type="supplier" />
              : id === 'customers' ? <PartiesScreen type="customer" />
              : id === 'sales' ? <SalesScreen />
              : id === 'payments' ? <PaymentsScreen />
              : id === 'dashboard' ? <DashboardScreen />
              : id === 'expenses' ? <ExpensesScreen />
              : id === 'ledger' ? <LedgerScreen />
              : <p>This screen is built in Phase {phase}.</p>}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
