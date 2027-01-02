import { useEffect, useRef, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import { WALK_IN_ID } from '../../../shared/parties'
import type { SaleFilter, SaleRow } from '../../../shared/sales'
import { Button, call, useToast } from '../../ui'
import { INPUT, PANEL } from '../purchases/common'
import { SaleForm } from './SaleForm'
import { SaleView } from './SaleView'

const EVERY: SaleFilter = { customerId: WALK_IN_ID, text: '' }

/** Walk-in sales. */
export function CounterScreen() {
  const [open, setOpen] = useState<number | 'new' | undefined>(location.hash === '#counter/new' ? 'new' : undefined)
  const [filter, setFilter] = useState(EVERY)
  const [rows, setRows] = useState<SaleRow[]>()
  const request = useRef(0)
  const toast = useToast()

  useEffect(() => {
    const mine = ++request.current
    call('sales.list', filter).then((r) => { if (mine === request.current) setRows(r) }, (e: Error) => toast(e.message, true))
  }, [filter, open])

  if (open === 'new') return <SaleForm onCancel={() => setOpen(undefined)} onSaved={setOpen} />
  if (open !== undefined)
    return <SaleView key={open} id={open} onBack={() => setOpen(undefined)} onNew={() => setOpen('new')} backLabel="Back to counter sales" />
  const change = (part: Partial<SaleFilter>) => setFilter((f) => ({ ...f, ...part }))
  return (
    <div className="space-y-3">
      <Button autoFocus onClick={() => setOpen('new')}>New counter sale</Button>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search counter sales" placeholder="Search bill number or item" value={filter.text}
          maxLength={100} onChange={(e) => change({ text: e.target.value })} className={`${INPUT} min-w-64 grow`} />
        <label>From <input type="date" className={INPUT} value={filter.from ?? ''} onChange={(e) => change({ from: e.target.value || undefined })} /></label>
        <label>To <input type="date" className={INPUT} value={filter.to ?? ''} onChange={(e) => change({ to: e.target.value || undefined })} /></label>
        <button type="button" className="underline" onClick={() => setFilter(EVERY)}>Clear</button>
      </div>
      {rows?.length === 500 && <p>Showing the newest 500. Narrow the dates to see older ones.</p>}
      {rows?.length === 0 && <p>No counter sales found.</p>}
      {!!rows?.length && (
        <div className={PANEL}>
          <table className="w-full text-left">
            <thead><tr className="border-b border-rule">
              <th className="py-2">Bill</th><th>Date</th><th>Items</th><th className="text-right">Total</th><th className="text-right">Profit</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={`cursor-pointer border-b border-rule hover:bg-rule ${r.voided ? 'opacity-60' : ''}`} onClick={() => setOpen(r.id)}>
                  {/* The button makes the row reachable by keyboard; its click reaches the row */}
                  <td className="py-1.5 whitespace-nowrap"><button type="button" className="underline">{r.docNo}</button>{r.voided && ' VOID'}
                    {!r.voided && r.returnedQty > 0 && <span className="ml-2 text-sm">{r.returnedQty} returned</span>}</td>
                  <td className="pr-3 whitespace-nowrap">{r.date}</td><td>{r.items}</td>
                  <td className="pl-3 text-right">{formatMoney(r.totalPaisa)}</td>
                  <td className="pl-3 text-right">{r.voided ? '-' : formatMoney(r.profitPaisa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
