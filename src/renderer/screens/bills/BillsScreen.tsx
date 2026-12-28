import { useEffect, useState } from 'react'
import type { BillRow } from '../../../shared/khata'
import { formatMoney } from '../../../shared/money'
import { call, useToast } from '../../ui'
import { BillView } from './BillView'
import { due } from './due'
import { PANEL } from '../purchases/common'

const TABS = [['all', 'All'], ['customer', 'Customers'], ['supplier', 'Suppliers']] as const

export function BillsScreen() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('all')
  const [rows, setRows] = useState<BillRow[]>()
  const [open, setOpen] = useState<BillRow>()
  const toast = useToast()
  useEffect(() => {
    // Read again after a bill is closed: it may have been restored
    if (!open) call('partyBills.list', tab === 'all' ? {} : { type: tab }).then(setRows, (e: Error) => toast(e.message, true))
  }, [tab, open])

  if (open) return <BillView type={open.type} id={open.id} onBack={() => { setRows(undefined); setOpen(undefined) }} backLabel="Back to bills" />

  return (
    <div className="space-y-3">
      <div className="flex gap-1">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => { setRows(undefined); setTab(key) }}
            className={`rounded border border-rule px-4 py-2 font-semibold ${tab === key ? 'bg-cover text-white' : 'bg-white'}`}>{label}</button>
        ))}
      </div>
      {rows?.length === 0 && <p>No bills yet. Make one from a customer or supplier profile.</p>}
      {!!rows?.length && (
        <div className={PANEL}>
          <table className="w-full text-left">
            <thead><tr className="border-b border-rule">
              <th className="py-2">Date</th><th>Bill</th><th>Type</th><th>Name</th><th className="text-right">Subtotal</th><th className="text-right">Remaining due</th>
            </tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={`${b.type}-${b.id}`} className="cursor-pointer border-b border-rule hover:bg-rule" onClick={() => setOpen(b)}>
                  <td className="py-1.5">{b.date}</td>
                  {/* The button makes the row reachable by keyboard; its click reaches the row */}
                  <td><button type="button" className="underline">{b.docNo}</button></td>
                  <td>{b.type === 'customer' ? 'Customer' : 'Supplier'}</td><td>{b.name}</td>
                  <td className="text-right">{formatMoney(b.subtotalPaisa)}</td><td className="text-right">{due(b.remainingPaisa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
