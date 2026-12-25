import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { formatMoney, parseMoney } from '../../../shared/money'
import { WALK_IN_ID, type PartyRow } from '../../../shared/parties'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { FixStock } from '../items/FixStock'
import { PartyForm } from '../parties/PartyForm'
import { INPUT, balanceText, money } from '../purchases/common'
import { ItemPicker } from '../purchases/ItemPicker'
import { PurchaseForm } from '../purchases/PurchaseForm'

interface Line { itemId: number; item: Stocked; label: string; stock: number; lastSold: number | null; qty: string; price: string }
type Stocked = { id: number; name: string; company: string; code: string; qty: number }
type Side = { kind: 'customer' } | { kind: 'purchase'; item: Stocked } | { kind: 'fix'; item: Stocked }

const count = (l: Line) => (/^\d+$/.test(l.qty.trim()) ? Number(l.qty) : 0)
const lineTotal = (l: Line) => (parseMoney(l.price) ?? 0) * count(l)
const label = (i: Stocked) => `${i.name} - ${i.company} - ${i.code}`

export function SaleForm({ onSaved, onCancel }: { onSaved: (id: number) => void; onCancel: () => void }) {
  const [customers, setCustomers] = useState<PartyRow[]>([])
  const [customerId, setCustomerId] = useState(WALK_IN_ID)
  const [date, setDate] = useState(businessDate())
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [discount, setDiscount] = useState('')
  const [received, setReceived] = useState('')
  const [method, setMethod] = useState<'cash' | 'bank' | 'wallet'>('cash')
  const [costs, setCosts] = useState<{ of: string; values: (number | null)[] }>()
  const [side, setSide] = useState<Side>()
  const [empty, setEmpty] = useState<Stocked>()
  const [askDate, setAskDate] = useState(false)
  const [focus, setFocus] = useState<number>()
  const [stockVersion, setStockVersion] = useState(0)
  const picker = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const request = useRef(0)
  const toast = useToast()
  const { busy, run } = useAction()
  const fail = (e: Error) => toast(e.message, true)

  const loadCustomers = async () => setCustomers(await call('customers.list', { archived: false }))
  useEffect(() => { loadCustomers().catch(fail); picker.current?.focus() }, [])

  const cell = (key: 'qty' | 'price', itemId: number) => root.current?.querySelector<HTMLInputElement>(`[data-cell="${key}-${itemId}"]`)
  useEffect(() => {
    if (focus === undefined) return
    cell('qty', focus)?.focus()
    setFocus(undefined)
  }, [focus, lines])

  // The cost comes from the main process, using the same code as saving
  const wanted = lines.filter((l) => count(l) > 0 && count(l) <= 100_000).map((l) => ({ itemId: l.itemId, qty: count(l) }))
  const key = JSON.stringify(wanted)
  useEffect(() => {
    const mine = ++request.current
    if (!wanted.length) return setCosts(undefined)
    call('sales.preview', { lines: wanted }).then((values) => { if (mine === request.current) setCosts({ of: key, values }) }, fail)
  }, [key, stockVersion])
  const costOf = (l: Line) => {
    if (costs?.of !== key) return undefined
    const at = wanted.findIndex((x) => x.itemId === l.itemId)
    return at < 0 ? undefined : costs.values[at] ?? undefined
  }

  const add = (item: Stocked & { lastSoldPaisa?: number | null }) => {
    setEmpty(undefined)
    if (item.qty === 0) return setEmpty(item)
    setLines((all) => all.some((l) => l.itemId === item.id) ? all
      : [...all, { itemId: item.id, item, label: label(item), stock: item.qty, lastSold: item.lastSoldPaisa ?? null, qty: '', price: '' }])
    setFocus(item.id)
  }
  const edit = (itemId: number, part: Partial<Line>) => { setAskDate(false); setLines((all) => all.map((l) => (l.itemId === itemId ? { ...l, ...part } : l))) }

  /** After a purchase or a stock correction, read the new quantities of every line. */
  const refresh = async (changed: Stocked) => {
    const stocks = new Map<number, number>()
    for (const l of lines) stocks.set(l.itemId, (await call('items.get', { id: l.itemId })).qty)
    const item = await call('items.get', { id: changed.id })
    setLines((all) => all.map((l) => ({ ...l, stock: stocks.get(l.itemId) ?? l.stock })))
    setStockVersion((v) => v + 1)
    setSide(undefined)
    add(item)
  }
  const shortcuts = (item: Stocked) => (
    <span className="ml-2 inline-flex gap-2">
      <button type="button" className="underline" onClick={() => setSide({ kind: 'purchase', item })}>Add purchase</button>
      <button type="button" className="underline" onClick={() => setSide({ kind: 'fix', item })}>Fix stock</button>
    </span>
  )

  const subtotal = lines.reduce((t, l) => t + lineTotal(l), 0)
  const off = parseMoney(discount.trim() || '0') ?? 0
  const total = Math.max(0, subtotal - off)
  const walkIn = customerId === WALK_IN_ID
  const paid = walkIn ? total : parseMoney(received.trim() || '0') ?? 0
  const customer = customers.find((c) => c.id === customerId)
  const priced = lines.length > 0 && lines.every((l) => count(l) > 0 && parseMoney(l.price) !== null && costOf(l) !== undefined)
  const cost = priced ? lines.reduce((t, l) => t + costOf(l)!, 0) : undefined

  const save = (dateConfirmed = false) => run(async () => {
    if (!date) throw new Error('Enter the date.')
    if (!lines.length) throw new Error('Add at least one item.')
    const input = lines.map((l) => {
      if (!count(l)) throw new Error(`${l.label}: enter the quantity as a whole number.`)
      if (count(l) > l.stock) throw new Error(`${l.label}: only ${l.stock} in stock.`)
      if (!l.price.trim()) throw new Error(`${l.label}: enter the price. Type 0 if it is free.`)
      return { itemId: l.itemId, qty: count(l), unitPricePaisa: money(l.price, l.label) }
    })
    const discountPaisa = money(discount, 'Discount')
    if (discountPaisa > subtotal) throw new Error('The discount is more than the bill.')
    const receivedPaisa = walkIn ? total : money(received, 'Received now')
    if (!dateConfirmed && date !== businessDate()) return setAskDate(true)
    const { id } = await call('sales.create', { customerId, businessDate: date, note, lines: input, discountPaisa, receivedPaisa, method })
    toast('Sale saved')
    onSaved(id)
  })

  // Enter: quantity, then price, then back to adding the next item. Ctrl+Enter saves.
  const keys = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    if (e.ctrlKey) { e.preventDefault(); return void save() }
    const [kind, id] = (e.target as HTMLElement).dataset['cell']?.split('-') ?? []
    if (!kind) return
    e.preventDefault()
    if (kind === 'qty') cell('price', Number(id))?.focus()
    else picker.current?.focus()
  }

  return (
    <>
      {side?.kind === 'customer' && <PartyForm type="customer" onCancel={() => setSide(undefined)}
        onSaved={(id) => void loadCustomers().then(() => { setCustomerId(id); setSide(undefined) }, fail)} />}
      {side?.kind === 'purchase' && <PurchaseForm start={side.item} onCancel={() => setSide(undefined)}
        onSaved={() => void refresh(side.item).catch(fail)} />}
      {side?.kind === 'fix' && <FixStock itemId={side.item.id} onCancel={() => setSide(undefined)}
        onDone={() => void refresh(side.item).catch(fail)} />}
      {/* Hidden, not removed, so the half-entered sale survives a quick form */}
      <div ref={root} onKeyDown={keys} className={side ? 'hidden' : 'space-y-4'}>
        <h2 className="text-lg font-semibold">New sale</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block font-semibold">Customer</span>
            <select aria-label="Customer" className={`${INPUT} w-64 py-2`} value={customerId}
              onChange={(e) => { setCustomerId(Number(e.target.value)); setReceived('') }}>
              <option value={WALK_IN_ID}>Walk-in Customer</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <Button plain onClick={() => setSide({ kind: 'customer' })}>New customer</Button>
          <Field label="Date" type="date" max={businessDate()} value={date} onChange={(e) => { setDate(e.target.value); setAskDate(false) }} />
        </div>
        <ItemPicker inputRef={picker} onPick={add} selling />
        {empty && (
          <p role="alert" className="rounded border border-cover bg-amber-100 p-3">
            <b>Out of stock:</b> {label(empty)}. If it is on the shelf:{shortcuts(empty)}
          </p>
        )}
        <table className="w-full text-left">
          <thead><tr className="border-b border-rule">
            <th className="py-2">Item</th><th>In stock</th><th>Quantity</th><th>Price per piece</th>
            <th className="text-right">Total</th><th className="text-right">Cost</th><th className="text-right">Profit</th><th />
          </tr></thead>
          <tbody>
            {lines.map((l) => {
              const c = costOf(l)
              const known = c !== undefined && parseMoney(l.price) !== null
              const below = known && lineTotal(l) < c
              const short = count(l) > l.stock
              return (
                <tr key={l.itemId} className={`border-b border-rule ${below ? 'bg-red-100 text-cover-deep' : ''}`}>
                  <td className="py-1.5">{l.label}
                    {l.lastSold !== null && <span className="block text-sm">Last sold {formatMoney(l.lastSold)}</span>}
                    {below && <b className="block text-sm">Below cost</b>}
                    {short && <b className="block text-sm text-cover">Only {l.stock} in stock{shortcuts({ ...l.item, qty: l.stock })}</b>}
                  </td>
                  <td>{l.stock}</td>
                  <td><input aria-label={`Quantity of ${l.label}`} data-cell={`qty-${l.itemId}`} inputMode="numeric" value={l.qty}
                    className={`${INPUT} w-20`} onChange={(e) => edit(l.itemId, { qty: e.target.value })} /></td>
                  <td><input aria-label={`Price of ${l.label}`} data-cell={`price-${l.itemId}`} inputMode="decimal" value={l.price}
                    className={`${INPUT} w-28`} onChange={(e) => edit(l.itemId, { price: e.target.value })} /></td>
                  <td className="text-right">{formatMoney(lineTotal(l))}</td>
                  <td className="text-right">{c === undefined ? '-' : formatMoney(c)}</td>
                  <td className="text-right">{known ? formatMoney(lineTotal(l) - c) : '-'}</td>
                  <td className="text-right"><button type="button" className="underline" onClick={() => setLines((all) => all.filter((x) => x.itemId !== l.itemId))}>Remove</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div className="flex flex-wrap items-end justify-end gap-4">
          <p className="mr-auto" data-testid="profit">Bill profit: {cost === undefined ? '-' : `Rs. ${formatMoney(total - cost)}`}
            {cost !== undefined && total < cost && <b className="ml-2 text-cover">The bill is below cost</b>}
          </p>
          <p>Subtotal: Rs. {formatMoney(subtotal)}</p>
          <Field label="Discount (Rs.)" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          <p className="text-xl font-semibold" data-testid="total">Total: Rs. {formatMoney(total)}</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {walkIn ? <p className="py-2">Walk-in pays in full: <b>Rs. {formatMoney(total)}</b></p>
            : <Field label="Received now (Rs.)" inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} />}
          <select aria-label="Received by" className={`${INPUT} py-2`} value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
            <option value="cash">Cash</option><option value="bank">Bank</option><option value="wallet">Wallet</option>
          </select>
          <div className="grow"><Field label="Note (optional, e.g. cheque number)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></div>
        </div>
        {!walkIn && customer && (
          <p>Now: {balanceText(customer.balancePaisa, 'customer')}. After saving: {balanceText(customer.balancePaisa + total - paid, 'customer')}.
            {paid > total && ` Rs. ${formatMoney(paid - total)} extra goes against the old balance.`}</p>
        )}
        {askDate && (
          <div role="alert" className="space-y-2 rounded border border-cover bg-amber-100 p-3">
            <p>The date is {date}, not today. Save the sale on that date?</p>
            <div className="flex gap-2">
              <Button onClick={() => void save(true)}>Save on {date}</Button>
              <Button plain onClick={() => setAskDate(false)}>Go back</Button>
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => void save()}>Save sale</Button>
          <Button plain onClick={onCancel}>Cancel</Button>
        </div>
        <p className="text-sm">Enter: quantity, price, next item. Ctrl+Enter: save.</p>
      </div>
    </>
  )
}
