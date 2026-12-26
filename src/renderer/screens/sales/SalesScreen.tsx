import { useEffect, useRef, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import { WALK_IN_ID, type PartyRow } from '../../../shared/parties'
import type { SaleFilter, SaleRow } from '../../../shared/sales'
import { Button, call, useToast } from '../../ui'
import { INPUT } from '../purchases/common'
import { SaleForm } from './SaleForm'
import { SaleView } from './SaleView'

export function SalesScreen() {
  const [open, setOpen] = useState<number | 'new'>()
  const [filter, setFilter] = useState<SaleFilter>({ text: '' })
  const [rows, setRows] = useState<SaleRow[]>([])
  const [customers, setCustomers] = useState<PartyRow[]>([])
  const request = useRef(0)
  const toast = useToast()
  const fail = (e: Error) => toast(e.message, true)

  useEffect(() => {
    Promise.all([call('customers.list', { archived: false }), call('customers.list', { archived: true })])
      .then(([a, b]) => setCustomers([...a, ...b]), fail)
  }, [open])
  useEffect(() => {
    const mine = ++request.current
    call('sales.list', filter).then((r) => { if (mine === request.current) setRows(r) }, fail)
  }, [filter, open])

  if (open === 'new') return <SaleForm onCancel={() => setOpen(undefined)} onSaved={setOpen} />
  if (open !== undefined) return <SaleView key={open} id={open} onBack={() => setOpen(undefined)} onNew={() => setOpen('new')} />
  const change = (part: Partial<SaleFilter>) => setFilter((f) => ({ ...f, ...part }))
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input aria-label="Search sales" placeholder="Search bill number, customer or item" value={filter.text}
          maxLength={100} onChange={(e) => change({ text: e.target.value })} className={`${INPUT} grow`} />
        <Button autoFocus onClick={() => setOpen('new')}>New sale</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label>From <input type="date" className={INPUT} value={filter.from ?? ''} onChange={(e) => change({ from: e.target.value || undefined })} /></label>
        <label>To <input type="date" className={INPUT} value={filter.to ?? ''} onChange={(e) => change({ to: e.target.value || undefined })} /></label>
        <select aria-label="Customer filter" className={INPUT} value={filter.customerId ?? ''} onChange={(e) => change({ customerId: Number(e.target.value) || undefined })}>
          <option value="">Customer: all</option>
          <option value={WALK_IN_ID}>Walk-in Customer</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button type="button" className="underline" onClick={() => setFilter({ text: '' })}>Clear</button>
      </div>
      {rows.length === 500 && <p>Showing the newest 500. Narrow the dates to see older ones.</p>}
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule">
          <th className="py-2">Bill</th><th>Date</th><th>Customer</th>
          <th className="text-right">Total</th><th className="text-right">Money held</th><th className="text-right">Profit</th>
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={`border-b border-rule ${r.voided ? 'opacity-60' : ''}`}>
              <td className="py-1.5"><button type="button" className="underline" onClick={() => setOpen(r.id)}>{r.docNo}</button>{r.voided && ' VOID'}{!r.voided && r.returnedQty > 0 && <span className="ml-2 text-sm">{r.returnedQty} returned</span>}</td>
              <td>{r.date}</td><td>{r.customer}</td>
              <td className="text-right">{formatMoney(r.totalPaisa)}</td><td className="text-right">{formatMoney(r.heldPaisa)}</td>
              <td className="text-right">{r.voided ? '-' : formatMoney(r.profitPaisa)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>No sales found.</p>}
    </div>
  )
}
