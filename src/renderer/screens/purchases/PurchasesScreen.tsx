import { useEffect, useRef, useState } from 'react'
import type { PartyRow } from '../../../shared/parties'
import { formatMoney } from '../../../shared/money'
import type { PurchaseFilter, PurchaseRow } from '../../../shared/purchases'
import { Button, call, useToast } from '../../ui'
import { INPUT } from './common'
import { PurchaseForm } from './PurchaseForm'
import { PurchaseView } from './PurchaseView'

export function PurchasesScreen() {
  const [open, setOpen] = useState<number | 'new'>()
  const [filter, setFilter] = useState<PurchaseFilter>({ text: '' })
  const [rows, setRows] = useState<PurchaseRow[]>([])
  const [suppliers, setSuppliers] = useState<PartyRow[]>([])
  const request = useRef(0)
  const toast = useToast()
  const fail = (e: Error) => toast(e.message, true)

  useEffect(() => {
    Promise.all([call('suppliers.list', { archived: false }), call('suppliers.list', { archived: true })])
      .then(([a, b]) => setSuppliers([...a, ...b]), fail)
  }, [open])
  useEffect(() => {
    const mine = ++request.current
    call('purchases.list', filter).then((r) => { if (mine === request.current) setRows(r) }, fail)
  }, [filter, open])

  if (open === 'new') return <PurchaseForm onCancel={() => setOpen(undefined)} onSaved={setOpen} />
  if (open !== undefined) return <PurchaseView id={open} onBack={() => setOpen(undefined)} />
  const change = (part: Partial<PurchaseFilter>) => setFilter((f) => ({ ...f, ...part }))
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input autoFocus aria-label="Search purchases" placeholder="Search number, their bill no., supplier or item" value={filter.text}
          maxLength={100} onChange={(e) => change({ text: e.target.value })} className={`${INPUT} grow`} />
        <Button onClick={() => setOpen('new')}>New purchase</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label>From <input type="date" className={INPUT} value={filter.from ?? ''} onChange={(e) => change({ from: e.target.value || undefined })} /></label>
        <label>To <input type="date" className={INPUT} value={filter.to ?? ''} onChange={(e) => change({ to: e.target.value || undefined })} /></label>
        <select aria-label="Supplier filter" className={INPUT} value={filter.supplierId ?? ''} onChange={(e) => change({ supplierId: Number(e.target.value) || undefined })}>
          <option value="">Supplier: all</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button type="button" className="underline" onClick={() => setFilter({ text: '' })}>Clear</button>
      </div>
      {rows.length === 500 && <p>Showing the newest 500. Narrow the dates to see older ones.</p>}
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule">
          <th className="py-2">Number</th><th>Date</th><th>Supplier</th><th>Their bill</th><th className="text-right">Total</th><th className="text-right">Paid</th>
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={`border-b border-rule ${r.voided ? 'opacity-60' : ''}`}>
              <td className="py-1.5"><button type="button" className="underline" onClick={() => setOpen(r.id)}>{r.docNo}</button>{r.voided && ' VOID'}</td>
              <td>{r.date}</td><td>{r.supplier}</td><td>{r.invoiceNo}</td>
              <td className="text-right">{formatMoney(r.totalPaisa)}</td><td className="text-right">{formatMoney(r.paidPaisa)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>No purchases found.</p>}
    </div>
  )
}
