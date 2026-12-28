import { useEffect, useState, type FormEvent } from 'react'
import type { ItemRow } from '../../../shared/items'
import type { PartyRow } from '../../../shared/parties'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { INPUT, money } from '../purchases/common'
import { useAsk } from './ask'
import { PartyForm } from './PartyForm'

/** A normal supplier entry, made from a sale that found the shelf short. */
export function QuickPurchase({ item, onDone, onCancel }: {
  item: Pick<ItemRow, 'id' | 'name' | 'company' | 'code'>; onDone: () => void; onCancel: () => void
}) {
  const [suppliers, setSuppliers] = useState<PartyRow[]>([])
  const [supplierId, setSupplierId] = useState(0)
  const [adding, setAdding] = useState(false)
  const [f, setF] = useState({ qty: '', cost: '', date: businessDate() })
  const ask = useAsk()
  const toast = useToast()
  const { busy, run } = useAction()
  const load = () => call('suppliers.list').then(setSuppliers, (e: Error) => toast(e.message, true))
  useEffect(() => { void load() }, [])
  const key = JSON.stringify([supplierId, f])

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      if (!supplierId) throw new Error('Choose the supplier.')
      const qty = /^\d+$/.test(f.qty.trim()) ? Number(f.qty) : 0
      if (!qty) throw new Error('Enter the quantity as a whole number.')
      if (!f.cost.trim()) throw new Error('Enter the cost per piece.')
      const pricePaisa = money(f.cost, 'Cost per piece')
      await ask.attempt(key, [pricePaisa === 0 && 'The cost is 0.', f.date !== businessDate() && `The date is ${f.date}, not today.`], async (allowDuplicate) => {
        await call('khata.add', { type: 'supplier', partyId: supplierId, itemId: item.id, qty, pricePaisa, businessDate: f.date, allowDuplicate })
        toast('Purchase added')
        onDone()
      })
    })
  }

  if (adding) return <PartyForm type="supplier" onCancel={() => setAdding(false)}
    onSaved={(id) => void load().then(() => { setSupplierId(id); setAdding(false) })} />
  const question = ask.question(key)
  return (
    <form onSubmit={save} className="space-y-3">
      <h3 className="text-lg font-semibold">Add purchase</h3>
      <p>{item.name} - {item.company} - {item.code}</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block grow">
          <span className="mb-1 block font-semibold">Supplier</span>
          <select autoFocus className={`${INPUT} w-full py-2`} value={supplierId} onChange={(e) => setSupplierId(Number(e.target.value))}>
            <option value={0}>Choose</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <Button plain onClick={() => setAdding(true)}>New supplier</Button>
      </div>
      <Field label="Quantity" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} />
      <Field label="Cost per piece (Rs.)" inputMode="decimal" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} />
      <Field label="Date" type="date" required max={businessDate()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
      {question && <p role="alert" className="bg-amber-100 p-2">{question}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>{question ? 'Add anyway' : 'Add purchase'}</Button>
        <Button plain onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
