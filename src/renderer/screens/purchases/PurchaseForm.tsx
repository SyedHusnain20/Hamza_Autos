import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { PartyRow } from '../../../shared/parties'
import { formatMoney, parseMoney } from '../../../shared/money'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { ItemForm } from '../items/ItemForm'
import { INPUT, money } from './common'
import { ItemPicker } from './ItemPicker'
import { PartyForm } from '../parties/PartyForm'

interface Line { itemId: number; label: string; stock: number; qty: string; cost: string }
const METHODS = [['cash', 'Cash'], ['bank', 'Bank'], ['wallet', 'Wallet']] as const

const lineTotal = (l: Line) => {
  const cost = parseMoney(l.cost)
  return cost !== null && /^\d+$/.test(l.qty) ? cost * Number(l.qty) : 0
}

export function PurchaseForm({ start, onSaved, onCancel }: {
  /** An item to begin with, used by the sale screen's "Add purchase". */
  start?: { id: number; name: string; company: string; code: string; qty: number }
  onSaved: (id: number) => void; onCancel: () => void
}) {
  const [suppliers, setSuppliers] = useState<PartyRow[]>([])
  const [supplierId, setSupplierId] = useState<number>()
  const [date, setDate] = useState(businessDate())
  const [invoice, setInvoice] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [paid, setPaid] = useState('')
  const [method, setMethod] = useState<'cash' | 'bank' | 'wallet'>('cash')
  const [adding, setAdding] = useState<'supplier' | 'item'>()
  const [askCost, setAskCost] = useState(false)
  const [askDate, setAskDate] = useState(false)
  const [askExtra, setAskExtra] = useState(false)
  const [focus, setFocus] = useState<number>()
  const picker = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const toast = useToast()
  const { busy, run } = useAction()

  const loadSuppliers = async () => setSuppliers(await call('suppliers.list', { archived: false }))
  useEffect(() => {
    loadSuppliers().catch((e: Error) => toast(e.message, true))
    if (start) add(start)
  }, [])
  const cell = (key: 'qty' | 'cost', itemId: number) => root.current?.querySelector<HTMLInputElement>(`[data-cell="${key}-${itemId}"]`)
  useEffect(() => {
    if (focus === undefined) return
    cell('qty', focus)?.focus()
    setFocus(undefined)
  }, [focus, lines])

  const add = (item: { id: number; name: string; company: string; code: string; qty: number }) => {
    // The same item twice goes to its existing line
    setLines((all) => all.some((l) => l.itemId === item.id) ? all
      : [...all, { itemId: item.id, label: `${item.name} - ${item.company} - ${item.code}`, stock: item.qty, qty: '', cost: '' }])
    setFocus(item.id)
  }
  const edit = (itemId: number, part: Partial<Line>) => { setAskCost(false); setAskDate(false); setAskExtra(false); setLines((all) => all.map((l) => (l.itemId === itemId ? { ...l, ...part } : l))) }

  const total = lines.reduce((t, l) => t + lineTotal(l), 0)
  const paidPaisa = parseMoney(paid.trim() || '0') ?? 0
  const supplier = suppliers.find((s) => s.id === supplierId)
  const previous = supplier?.balancePaisa ?? 0
  const remaining = previous + total - paidPaisa
  // How much of the money paid now would be held by the supplier as an advance
  const extra = Math.max(0, Math.min(paidPaisa, -remaining))

  const save = (zeroCostConfirmed = false, dateConfirmed = false, extraConfirmed = false) => run(async () => {
    if (!supplierId) throw new Error('Choose the supplier.')
    if (!date) throw new Error('Enter the date.')
    if (!lines.length) throw new Error('Add at least one item.')
    const input = lines.map((l) => {
      if (!/^\d+$/.test(l.qty.trim()) || Number(l.qty) === 0) throw new Error(`${l.label}: enter the quantity as a whole number.`)
      if (!l.cost.trim()) throw new Error(`${l.label}: enter the cost per piece. Type 0 if it was free.`)
      return { itemId: l.itemId, qty: Number(l.qty), unitCostPaisa: money(l.cost, l.label) }
    })
    const paidNow = money(paid, 'Paid now')
    if (!zeroCostConfirmed && input.some((l) => l.unitCostPaisa === 0)) return setAskCost(true)
    setAskCost(false)
    if (!dateConfirmed && date !== businessDate()) return setAskDate(true)
    setAskDate(false)
    if (!extraConfirmed && extra > 0) return setAskExtra(true)
    const { id } = await call('purchases.create', {
      supplierId, businessDate: date, supplierInvoiceNo: invoice, note, lines: input, paidPaisa: paidNow, method
    })
    toast('Purchase saved')
    onSaved(id)
  })

  // Enter: quantity, then cost, then back to adding the next item. Ctrl+Enter saves.
  const keys = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    if (e.ctrlKey) { e.preventDefault(); return void save() }
    const [key, id] = (e.target as HTMLElement).dataset['cell']?.split('-') ?? []
    if (!key) return
    e.preventDefault()
    if (key === 'qty') cell('cost', Number(id))?.focus()
    else picker.current?.focus()
  }

  return (
    <>
      {adding === 'supplier' && <PartyForm type="supplier" onCancel={() => setAdding(undefined)}
        onSaved={(id) => void loadSuppliers().then(() => { setSupplierId(id); setAdding(undefined) })} />}
      {adding === 'item' && <ItemForm start={{ mode: 'new' }} onClose={() => setAdding(undefined)}
        onCreated={(id) => void call('items.get', { id }).then((item) => { setAdding(undefined); add(item) })} />}
      {/* Hidden, not removed, so the half-entered purchase survives a quick add */}
      <div ref={root} onKeyDown={keys} className={adding ? 'hidden' : 'space-y-4'}>
        <h2 className="text-lg font-semibold">New purchase</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block font-semibold">Supplier</span>
            <select autoFocus aria-label="Supplier" className={`${INPUT} w-64 py-2`} value={supplierId ?? ''} onChange={(e) => { setSupplierId(Number(e.target.value) || undefined); setAskExtra(false) }}>
              <option value="">Choose…</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <Button plain onClick={() => setAdding('supplier')}>New supplier</Button>
          <Field label="Date" type="date" max={businessDate()} value={date} onChange={(e) => { setDate(e.target.value); setAskDate(false); setAskExtra(false) }} />
          <Field label="Their bill no. (optional)" value={invoice} maxLength={40} onChange={(e) => setInvoice(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <ItemPicker inputRef={picker} onPick={add} />
          <Button plain onClick={() => setAdding('item')}>New item</Button>
        </div>
        <table className="w-full text-left">
          <thead><tr className="border-b border-rule">
            <th className="py-2">Item</th><th>In stock</th><th>Quantity</th><th>Cost per piece</th><th className="text-right">Total</th><th />
          </tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.itemId} className="border-b border-rule">
                <td className="py-1.5">{l.label}</td><td>{l.stock}</td>
                <td><input aria-label={`Quantity of ${l.label}`} data-cell={`qty-${l.itemId}`} inputMode="numeric" value={l.qty}
                  className={`${INPUT} w-24`} onChange={(e) => edit(l.itemId, { qty: e.target.value })} /></td>
                <td><input aria-label={`Cost of ${l.label}`} data-cell={`cost-${l.itemId}`} inputMode="decimal" value={l.cost}
                  className={`${INPUT} w-32`} onChange={(e) => edit(l.itemId, { cost: e.target.value })} /></td>
                <td className="text-right">{formatMoney(lineTotal(l))}</td>
                <td className="text-right"><button type="button" className="underline" onClick={() => setLines((all) => all.filter((x) => x.itemId !== l.itemId))}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-right text-xl font-semibold" data-testid="total">Total: Rs. {formatMoney(total)}</p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Paid now (Rs.)" inputMode="decimal" value={paid} onChange={(e) => { setPaid(e.target.value); setAskExtra(false) }} />
          <select aria-label="Paid by" className={`${INPUT} py-2`} value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
            {METHODS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <div className="grow"><Field label="Note (optional)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></div>
        </div>
        {supplier && (
          <dl className="ml-auto grid w-72 grid-cols-[1fr_auto] gap-x-4" data-testid="dues">
            <dt>{previous < 0 ? 'Previous advance' : 'Previous due'}</dt><dd className="text-right">Rs. {formatMoney(Math.abs(previous))}</dd>
            <dt>This purchase</dt><dd className="text-right">Rs. {formatMoney(total)}</dd>
            <dt>Paid now</dt><dd className="text-right">Rs. {formatMoney(paidPaisa)}</dd>
            <dt className="border-t border-rule font-semibold">{remaining < 0 ? 'Advance after saving' : 'Remaining'}</dt>
            <dd className="border-t border-rule text-right font-semibold">Rs. {formatMoney(Math.abs(remaining))}</dd>
          </dl>
        )}
        {askCost && (
          <div role="alert" className="space-y-2 rounded border border-cover bg-amber-100 p-3">
            <p>A line has cost 0. Those pieces will count as free and raise the profit.</p>
            <div className="flex gap-2">
              <Button onClick={() => void save(true)}>Save with cost 0</Button>
              <Button plain onClick={() => setAskCost(false)}>Go back</Button>
            </div>
          </div>
        )}
        {askDate && (
          <div role="alert" className="space-y-2 rounded border border-cover bg-amber-100 p-3">
            <p>The date is {date}, not today. Save the purchase on that date?</p>
            <div className="flex gap-2">
              <Button onClick={() => void save(true, true)}>Save on {date}</Button>
              <Button plain onClick={() => setAskDate(false)}>Go back</Button>
            </div>
          </div>
        )}
        {askExtra && extra > 0 && (
          <div role="alert" className="space-y-2 rounded border border-cover bg-amber-100 p-3">
            <p>You are paying more than is due. Rs. {formatMoney(extra)} will stay with the supplier as an advance.</p>
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => void save(true, true, true)}>Save anyway</Button>
              <Button plain onClick={() => setAskExtra(false)}>Go back</Button>
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => void save()}>Save purchase</Button>
          <Button plain onClick={onCancel}>Cancel</Button>
        </div>
        <p className="text-sm">Enter: quantity, cost, next item. Ctrl+Enter: save.</p>
      </div>
    </>
  )
}
