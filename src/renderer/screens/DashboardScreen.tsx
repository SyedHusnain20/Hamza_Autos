import { useEffect, useState } from 'react'
import type { Dashboard } from '../../shared/ledger'
import { call, useToast } from '../ui'
import { rupees } from './ledger/common'

export function DashboardScreen() {
  const [data, setData] = useState<Dashboard>()
  const toast = useToast()
  useEffect(() => { call('dashboard.get').then(setData, (e: Error) => toast(e.message, true)) }, [])
  if (!data) return null
  // name, amount, screen it opens, note, width out of six
  const tiles = [
    ['Profit today', data.grossProfit, 'ledger', 'Sales less the cost of the pieces sold', 'col-span-6'],
    ['Sales today', data.sales, 'counter', 'Counter and khata sales', 'col-span-2'],
    ['Expenses today', data.expenses, 'ledger', 'Taken off only in the next figure', 'col-span-2'],
    ['Profit after expenses', data.netProfit, 'ledger', 'Less expenses and stock loss', 'col-span-2'],
    ['Customers owe us', data.receivable, 'customers', 'Advances not taken off', 'col-span-3'],
    ['We owe suppliers', data.payable, 'suppliers', 'Advances not taken off', 'col-span-3']
  ] as const
  return (
    <div className="space-y-4">
      <div className="flex max-w-4xl flex-wrap items-center gap-2">
        <p className="mr-auto text-lg">{new Date(data.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
        <a href="#counter/new" className="rounded bg-action px-4 py-2 font-semibold text-white shadow-sm">New counter sale</a>
        <a href="#customers" className="rounded border border-rule bg-white px-4 py-2 font-semibold">Open a customer</a>
        <a href="#items" className="rounded border border-rule bg-white px-4 py-2 font-semibold">Check stock</a>
      </div>
      <ul className="grid max-w-4xl grid-cols-6 gap-4">
        {tiles.map(([name, value, screen, note, width], i) => (
          <li key={name} className={width} data-testid={name}>
            <a href={`#${screen}`} className={`block h-full rounded-lg border border-rule bg-white p-4 hover:border-cover ${i === 0 ? 'border-l-4 border-l-action' : ''}`}>
              <p className="font-semibold">{name}</p>
              <p className={`my-1 font-semibold ${i === 0 ? 'text-5xl' : 'text-2xl'} ${value < 0 ? 'text-cover' : ''}`}>{rupees(value)}</p>
              <p className="text-sm">{note}</p>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
