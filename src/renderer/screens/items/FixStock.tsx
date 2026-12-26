import { useEffect, useState, type FormEvent } from 'react'
import { ADJUSTMENT_REASONS, type AdjustmentReason, type ItemDetail } from '../../../shared/items'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { INPUT, money } from '../purchases/common'

const REASONS = { ...ADJUSTMENT_REASONS, opening_mistake: 'Opening entry mistake (does not change profit)' }
type Reason = AdjustmentReason

export function FixStock({ itemId, onDone, onCancel }: { itemId: number; onDone: () => void; onCancel: () => void }) {
  const [item, setItem] = useState<ItemDetail>()
  const [adding, setAdding] = useState(true)
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState<Reason>('count_correction')
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(businessDate())
  const [warning, setWarning] = useState('')
  const toast = useToast()
  const { busy, run } = useAction()
  useEffect(() => { call('items.get', { id: itemId }).then(setItem, (e: Error) => toast(e.message, true)) }, [itemId])
  if (!item) return null

  const count = /^\d+$/.test(qty.trim()) ? Number(qty) : 0
  const delta = adding ? count : -count
  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      if (!count) throw new Error('Enter the number of pieces.')
      const doubt = date !== businessDate() ? `The date is ${date}, not today.` : ''
      if (doubt && doubt !== warning) return setWarning(doubt)
      await call('adjustments.create', {
        itemId, qtyDelta: delta, reason, note, businessDate: date,
        unitCostPaisa: adding && cost.trim() ? money(cost, 'Cost per piece') : undefined
      })
      toast('Stock corrected')
      onDone()
    })
  }
  const reasons = (Object.keys(REASONS) as Reason[]).filter((r) => !adding || (r !== 'damaged' && r !== 'lost'))

  return (
    <form onSubmit={save} className="max-w-xl space-y-3">
      <h2 className="text-lg font-semibold">Fix stock</h2>
      <p>{item.name} - {item.company} - {item.code}</p>
      <div className="flex items-end gap-2">
        <select aria-label="Change" autoFocus className={`${INPUT} py-2`} value={adding ? 'add' : 'remove'}
          onChange={(e) => { setAdding(e.target.value === 'add'); setReason('count_correction') }}>
          <option value="add">Add pieces</option><option value="remove">Remove pieces</option>
        </select>
        <Field label="Pieces" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
      </div>
      <label className="block">
        <span className="mb-1 block font-semibold">Reason</span>
        <select className={`${INPUT} py-2`} value={reason} onChange={(e) => setReason(e.target.value as Reason)}>
          {reasons.map((r) => <option key={r} value={r}>{REASONS[r]}</option>)}
        </select>
      </label>
      {adding && <Field label={`Cost per piece (Rs.)${item.qty > 0 ? ', blank = current average' : ''}`} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />}
      <Field label="Date" type="date" required max={businessDate()} value={date} onChange={(e) => setDate(e.target.value)} />
      <Field label="Note (optional)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      <p data-testid="stock-after">Stock: {item.qty} now, {item.qty + delta} after saving.</p>
      {!adding && reason !== 'opening_mistake' && <p>Removed pieces count as a stock loss in profit.</p>}
      {warning && <p role="alert" className="bg-amber-100 p-2">{warning}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>{warning ? 'Save anyway' : 'Save correction'}</Button>
        <Button plain onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
