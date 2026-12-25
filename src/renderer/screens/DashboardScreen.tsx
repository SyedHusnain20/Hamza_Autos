import { useEffect, useState } from 'react'
import type { Dashboard } from '../../shared/ledger'
import { call, useToast } from '../ui'
import { rupees } from './ledger/common'

export function DashboardScreen() {
  const [data, setData] = useState<Dashboard>()
  const toast = useToast()
  useEffect(() => { call('dashboard.get').then(setData, (e: Error) => toast(e.message, true)) }, [])
  if (!data) return null
  const tiles = [
    ['Sales today', rupees(data.sales), `${data.salesCount} ${data.salesCount === 1 ? 'bill' : 'bills'}`],
    ['Gross profit today', rupees(data.grossProfit), 'Sales less the cost of the pieces sold'],
    ['Net profit today', rupees(data.netProfit), 'Also less stock loss and expenses'],
    ['Cash in hand', rupees(data.cashInHand), 'Cash only, not bank or wallet'],
    ['Customers owe us', rupees(data.receivable), 'Advances not taken off'],
    ['We owe suppliers', rupees(data.payable), 'Advances not taken off']
  ] as const
  return (
    <div className="space-y-4">
      <p>{data.date}</p>
      <ul className="grid max-w-4xl grid-cols-3 gap-4">
        {tiles.map(([name, value, hint]) => (
          <li key={name} className="rounded border border-rule bg-white p-4" data-testid={name}>
            <p className="font-semibold">{name}</p>
            <p className="my-1 text-2xl font-semibold">{value}</p>
            <p className="text-sm">{hint}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
