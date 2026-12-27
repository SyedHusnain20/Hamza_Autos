import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { ItemRow } from '../../../shared/items'
import { parseMoney } from '../../../shared/money'
import type { PartyType } from '../../../shared/parties'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { FixStock } from '../items/FixStock'
import { ItemForm } from '../items/ItemForm'
import { rupees } from '../ledger/common'
import { money } from '../purchases/common'
import { ItemPicker } from '../purchases/ItemPicker'
import { useAsk } from './ask'
import { QuickPurchase } from './QuickPurchase'

/** The current row of one item, found by the words that name it. */
export async function itemRow(item: { id: number; name: string; company: string; code: string }) {
  const rows = await call('items.list', { text: `${item.name} ${item.company} ${item.code}`.slice(0, 100), warehouseIds: [], stock: 'all' })
  return rows.find((r) => r.id === item.id)
}

const EMPTY = { qty: '', price: '', note: '', billNo: '' }

/** "Add sale" or "Add purchase": one item per press, saved at once. */
export function EntryPanel({ type, partyId, version, onSaved }: {
  type: PartyType; partyId: number; /** Changes whenever stock may have. */ version: number; onSaved: () => void
}) {
  const customer = type === 'customer'
  const title = customer ? 'Add sale' : 'Add purchase'
  const [item, setItem] = useState<ItemRow>()
  const [f, setF] = useState(EMPTY)
  // Kept for as long as the profile is open
  const [date, setDate] = useState(businessDate())
  const [side, setSide] = useState<'purchase' | 'fix' | 'new'>()
  const [cost, setCost] = useState<{ of: number; value: number | null }>()
  const picker = useRef<HTMLInputElement>(null)
  const qtyBox = useRef<HTMLDivElement>(null)
  const priceBox = useRef<HTMLDivElement>(null)
  const ask = useAsk()
  const toast = useToast()
  const { busy, run } = useAction()
  const fail = (e: Error) => toast(e.message, true)

  const focus = (box: typeof qtyBox) => box.current?.querySelector('input')?.focus()
  useEffect(() => { if (item) focus(qtyBox) }, [item?.id])
  const refresh = () => { if (item) itemRow(item).then(setItem, fail) }
  useEffect(refresh, [version])

  const qty = /^\d+$/.test(f.qty.trim()) ? Number(f.qty) : 0
  const price = f.price.trim() ? parseMoney(f.price) : null
  const short = customer && !!item && (item.qty === 0 || qty > item.qty)
  // The cost comes from the main process, using the same code as saving
  useEffect(() => {
    setCost(undefined)
    if (customer && item && qty > 0 && qty <= item.qty)
      call('sales.preview', { lines: [{ itemId: item.id, qty }] }).then(([value]) => setCost({ of: qty, value: value ?? null }), fail)
  }, [item, qty])

  const total = price === null ? 0 : price * qty
  const known = cost?.of === qty && cost.value !== null && price !== null ? total - cost.value : undefined
  const key = JSON.stringify([item?.id, f, date])
  const question = ask.question(key)

  const add = () => void run(async () => {
    if (!item) throw new Error('Choose an item first.')
    if (!qty) throw new Error('Enter the quantity as a whole number.')
    if (short) throw new Error(`Only ${item.qty} in stock.`)
    if (!f.price.trim()) throw new Error(customer ? 'Enter the price. Type 0 if it is free.' : 'Enter the cost per piece.')
    const pricePaisa = money(f.price, 'Price')
    if (!date) throw new Error('Enter the date.')
    const doubts = [!customer && pricePaisa === 0 && 'The cost is 0.', date !== businessDate() && `The date is ${date}, not today.`]
    await ask.attempt(key, doubts, async (allowDuplicate) => {
      await call('khata.add', { type, partyId, itemId: item.id, qty, pricePaisa, businessDate: date, allowDuplicate,
        ...(f.note.trim() && { note: f.note.trim() }), ...(f.billNo.trim() && { supplierBillNo: f.billNo.trim() }) })
      toast(customer ? 'Sale added' : 'Purchase added')
      setItem(undefined)
      // Their bill number usually covers several items in a row
      setF({ ...EMPTY, billNo: f.billNo })
      picker.current?.focus()
      onSaved()
    })
  })

  // Enter: quantity, then price, then add
  const keys = (from: 'qty' | 'price') => (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    // A key held down must not answer a question it has only just raised
    if (e.repeat) return
    if (from === 'qty') focus(priceBox)
    else add()
  }
  const back = () => setSide(undefined)
  const fixed = () => { back(); refresh(); onSaved() }

  return (
    <section aria-label={title} className="rounded border border-rule bg-white p-4">
      {side === 'purchase' && item && <QuickPurchase item={item} onCancel={back} onDone={fixed} />}
      {side === 'fix' && item && <FixStock itemId={item.id} onCancel={back} onDone={fixed} />}
      {side === 'new' && <ItemForm start={{ mode: 'new' }} onClose={back} onCreated={(id) => void call('items.get', { id })
        .then(itemRow).then((row) => { setItem(row); setF((now) => ({ ...now, qty: '', price: '' })); back() }, fail)} />}
      {/* Hidden, not removed, so the half-filled entry survives a quick form */}
      <div className={side ? 'hidden' : 'space-y-3'}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          {!customer && <Button plain onClick={() => setSide('new')}>New item</Button>}
        </div>
        <ItemPicker inputRef={picker} selling={customer} onPick={(picked) => { setItem(picked); setF((now) => ({ ...now, qty: '', price: '' })) }} />
        {item && (
          <p data-testid="picked-item">
            <b>{item.name} - {item.company} - {item.code}</b><br />
            {item.qty} in stock · Cost {rupees(item.avgPaisa)}{item.lastSoldPaisa !== null && ` · Last sold ${rupees(item.lastSoldPaisa)}`}
          </p>
        )}
        {short && item && (
          <div role="alert" className="rounded border border-cover bg-amber-100 p-3">
            <b>{item.qty === 0 ? 'Out of stock.' : `Only ${item.qty} in stock.`}</b> If it is on the shelf:
            <span className="ml-2 inline-flex gap-3">
              <button type="button" className="underline" onClick={() => setSide('purchase')}>Add purchase</button>
              <button type="button" className="underline" onClick={() => setSide('fix')}>Fix stock</button>
            </span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div ref={qtyBox} onKeyDown={keys('qty')}>
            <Field label="Quantity" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} />
          </div>
          <div ref={priceBox} onKeyDown={keys('price')}>
            <Field label={customer ? 'Price per piece (Rs.)' : 'Cost per piece (Rs.)'} inputMode="decimal" value={f.price}
              onChange={(e) => setF({ ...f, price: e.target.value })} />
          </div>
          <Field label="Date" type="date" required max={businessDate()} value={date} onChange={(e) => setDate(e.target.value)} />
          <Field label="Note (optional)" maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          {!customer && <Field label="Their bill no. (optional)" maxLength={40} value={f.billNo} onChange={(e) => setF({ ...f, billNo: e.target.value })} />}
        </div>
        <p data-testid="entry-total" className="font-semibold">
          Total: {rupees(total)}{customer && known !== undefined && ` · Profit: ${rupees(known)}`}
          {known !== undefined && known < 0 && <b className="ml-2 text-cover">Below cost</b>}
        </p>
        {question && <p role="alert" className="bg-amber-100 p-2">{question}</p>}
        <Button disabled={busy || short} onClick={add}>{question ? 'Add anyway' : title}</Button>
      </div>
    </section>
  )
}
