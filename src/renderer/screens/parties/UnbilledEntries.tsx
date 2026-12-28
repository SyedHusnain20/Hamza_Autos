import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { ItemRow } from '../../../shared/items'
import { formatMoney } from '../../../shared/money'
import type { KhataEntry } from '../../../shared/khata'
import type { PartyType } from '../../../shared/parties'
import { businessDate } from '../../../shared/time'
import { Button, call, useAction, useToast } from '../../ui'
import { rupees } from '../ledger/common'
import { INPUT, PANEL, money } from '../purchases/common'
import { ItemPicker } from '../purchases/ItemPicker'
import { useAsk } from './ask'

/** An entry being changed, in its own row: item, quantity, price and date. */
function EditRow({ type, entry, onDone, onCancel }: { type: PartyType; entry: KhataEntry; onDone: () => void; onCancel: () => void }) {
  const [item, setItem] = useState<{ id: number; label: string } | undefined>({ id: entry.itemId, label: entry.label })
  const [qty, setQty] = useState(String(entry.qty))
  const [price, setPrice] = useState(formatMoney(entry.pricePaisa))
  const [date, setDate] = useState(entry.date)
  const picker = useRef<HTMLInputElement>(null)
  const ask = useAsk()
  const toast = useToast()
  const { busy, run } = useAction()
  const key = JSON.stringify([item?.id, qty, price, date])
  const question = ask.question(key)
  const save = () => void run(async () => {
    if (!item) throw new Error('Choose an item.')
    const count = /^\d+$/.test(qty.trim()) ? Number(qty) : 0
    if (!count) throw new Error('Enter the quantity as a whole number.')
    if (!price.trim()) throw new Error('Enter the price.')
    const pricePaisa = money(price, 'Price')
    const doubts = [type === 'supplier' && pricePaisa === 0 && 'The cost is 0.',
      date !== entry.date && date !== businessDate() && `The date is ${date}, not today.`]
    await ask.attempt(key, doubts, async (allowDuplicate) => {
      await call('khata.edit', { type, id: entry.id, itemId: item.id, qty: count, pricePaisa, businessDate: date, allowDuplicate })
      toast('Entry changed')
      onDone()
    })
  })
  useEffect(() => { if (!item) picker.current?.focus() }, [item])
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onCancel()
    // The item search uses Enter itself and marks it handled
    if (e.key === 'Enter' && !e.defaultPrevented && !e.repeat && e.target instanceof HTMLInputElement) save()
  }
  return (
    <tr className="border-b border-rule bg-amber-50 align-top" onKeyDown={keys}>
      <td />
      <td className="py-1.5"><input aria-label="Entry date" type="date" max={businessDate()} value={date} className={INPUT} onChange={(e) => setDate(e.target.value)} /></td>
      <td className="py-1.5">
        {item ? <span>{item.label} <button type="button" className="underline" onClick={() => setItem(undefined)}>Change item</button></span>
          : <ItemPicker inputRef={picker} onPick={(i: ItemRow) => setItem({ id: i.id, label: `${i.name} - ${i.company} - ${i.code}` })} />}
        {question && <p role="alert" className="bg-amber-100 p-2">{question}</p>}
      </td>
      <td><input aria-label="Entry quantity" inputMode="numeric" autoFocus value={qty} className={`${INPUT} w-16`} onChange={(e) => setQty(e.target.value)} /></td>
      <td><input aria-label="Entry price" inputMode="decimal" value={price} className={`${INPUT} w-24`} onChange={(e) => setPrice(e.target.value)} /></td>
      <td />
      <td className="space-x-2 py-1.5 text-right whitespace-nowrap">
        <Button disabled={busy} onClick={save}>{question ? 'Save anyway' : 'Save'}</Button>
        <Button plain onClick={onCancel}>Cancel</Button>
      </td>
    </tr>
  )
}

export function UnbilledEntries({ type, entries, ticked, onTick, onReturn, onChanged }: {
  type: PartyType; entries: KhataEntry[]; ticked: (id: number) => boolean; onTick: (ids: number[], on: boolean) => void
  onReturn: (entry: KhataEntry) => void; onChanged: () => void
}) {
  const title = type === 'customer' ? 'Sales (unbilled)' : 'Purchases (unbilled)'
  const [editing, setEditing] = useState<number>()
  const [deleting, setDeleting] = useState<KhataEntry>()
  const { busy, run } = useAction()
  const all = entries.every((e) => ticked(e.id))
  return (
    <section aria-label={title} className={`${PANEL} space-y-2`}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {deleting && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded border border-cover bg-amber-100 p-3">
          <span className="mr-auto">Delete {deleting.qty} × {deleting.label}, {rupees(deleting.totalPaisa)}, {deleting.date}?</span>
          <Button disabled={busy} onClick={() => void run(async () => {
            try { await call('khata.delete', { type, id: deleting.id }) } finally { setDeleting(undefined) }
            onChanged()
          }, 'Entry deleted')}>Yes, delete</Button>
          <Button plain onClick={() => setDeleting(undefined)}>No</Button>
        </div>
      )}
      {entries.length === 0 ? <p>None.</p> : (
        <table className="w-full text-left">
          <thead><tr className="border-b border-rule">
            <th className="w-8"><input type="checkbox" aria-label={`Select all ${title}`} checked={all}
              onChange={() => onTick(entries.map((e) => e.id), !all)} /></th>
            <th className="py-2">Date</th><th>Item</th><th>Qty</th><th>Rate</th><th className="text-right">Total</th><th />
          </tr></thead>
          <tbody>
            {entries.map((e) => editing === e.id ? (
              <EditRow key={e.id} type={type} entry={e} onCancel={() => setEditing(undefined)} onDone={() => { setEditing(undefined); onChanged() }} />
            ) : (
              <tr key={e.id} className="border-b border-rule">
                <td><input type="checkbox" aria-label={`Select ${e.docNo}`} checked={ticked(e.id)} onChange={() => onTick([e.id], !ticked(e.id))} /></td>
                <td className="py-1.5 whitespace-nowrap">{e.date}</td>
                <td>{e.label}
                  {(e.note || e.supplierBillNo) && <span className="block text-sm">{[e.supplierBillNo && `Their bill ${e.supplierBillNo}`, e.note].filter(Boolean).join(' · ')}</span>}
                  {e.returnedQty > 0 && <span className="block text-sm">{e.returnedQty} returned</span>}
                </td>
                <td>{e.qty}</td><td>{formatMoney(e.pricePaisa)}</td><td className="text-right">{formatMoney(e.totalPaisa)}</td>
                <td className="space-x-3 text-right whitespace-nowrap">
                  <button type="button" className="underline" aria-label={`Edit ${e.docNo}`} onClick={() => setEditing(e.id)}>Edit</button>
                  <button type="button" className="underline" aria-label={`Delete ${e.docNo}`} onClick={() => setDeleting(e)}>Delete</button>
                  {e.returnedQty < e.qty && <button type="button" className="underline" aria-label={`Return ${e.docNo}`} onClick={() => onReturn(e)}>Return</button>}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td /><td className="py-1.5 font-semibold" colSpan={4}>Unbilled subtotal</td>
            <td className="text-right font-semibold">{formatMoney(entries.reduce((t, e) => t + e.totalPaisa, 0))}</td><td /></tr></tfoot>
        </table>
      )}
    </section>
  )
}
