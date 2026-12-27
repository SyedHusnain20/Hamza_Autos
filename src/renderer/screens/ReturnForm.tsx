import { useEffect, useRef, useState, type FormEvent } from 'react'
import { businessDate } from '../../shared/time'
import { Button, Field, call, useAction, useToast } from '../ui'
import { rupees } from './ledger/common'

interface Line { id: number; label: string; qty: number; returnedQty: number; unitPaisa: number }
type Props = { docId: number; docNo: string; billDate: string; lines: Line[]; onDone: () => void; onCancel: () => void } &
  ({ type: 'sale'; walkIn: boolean } | { type: 'purchase' })

/** Returns pieces of one sale or one purchase. The sale figures come from the engine, so they match what is saved. */
export function ReturnForm(props: Props) {
  const { type, docId, docNo, billDate, lines, onDone, onCancel } = props
  const walkIn = props.type === 'sale' && props.walkIn
  const [qty, setQty] = useState<Record<number, string>>({})
  const [date, setDate] = useState(businessDate())
  const [note, setNote] = useState('')
  const [cash, setCash] = useState(false)
  const [warning, setWarning] = useState('')
  const [preview, setPreview] = useState<{ totalPaisa: number; refundPaisa: number }>()
  const [problem, setProblem] = useState('')
  const request = useRef(0)
  const toast = useToast()
  const { busy, run } = useAction()

  const chosen = lines.map((l) => {
    const text = (qty[l.id] ?? '').trim()
    const count = /^\d+$/.test(text) ? Number(text) : 0
    return { ...l, count, bad: text !== '' && (!/^\d+$/.test(text) || count > l.qty - l.returnedQty) }
  })
  const picked = chosen.filter((l) => l.count > 0)
  const invalid = chosen.some((l) => l.bad)
  const saleInput = () => ({ saleId: docId, businessDate: date, refundCash: cash,
    lines: picked.map((l) => ({ saleLineId: l.id, qty: l.count })), ...(note.trim() && { note: note.trim() }) })
  const key = JSON.stringify([picked.map((l) => [l.id, l.count]), date, cash])

  useEffect(() => {
    const mine = ++request.current
    setPreview(undefined)
    setProblem('')
    setWarning('')
    if (type !== 'sale' || invalid || !picked.length || !date) return
    call('saleReturns.preview', saleInput()).then(
      (r) => { if (mine === request.current) setPreview(r) },
      (e: Error) => { if (mine === request.current) setProblem(e.message) })
  }, [key])

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      if (invalid) throw new Error('Check the pieces. You cannot return more than are left on the bill.')
      if (!picked.length) throw new Error('Enter the pieces to return.')
      const doubt = date !== businessDate() ? `The date is ${date}, not today.` : ''
      if (doubt && !warning) return setWarning(doubt)
      if (type === 'sale') await call('saleReturns.create', saleInput())
      else await call('purchaseReturns.create', { purchaseId: docId, businessDate: date,
        lines: picked.map((l) => ({ purchaseLineId: l.id, qty: l.count })), ...(note.trim() && { note: note.trim() }) })
      toast('Return saved')
      onDone()
    })
  }

  return (
    <form className="max-w-3xl space-y-3 rounded border border-cover p-4" onSubmit={save}>
      <h3 className="text-lg font-semibold">Return from {docNo}</h3>
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule">
          <th className="py-1">Item</th><th className="text-right">On bill</th><th className="text-right">Already returned</th><th className="pl-4">Return now</th>
        </tr></thead>
        <tbody>
          {chosen.map((l, i) => (
            <tr key={l.id} className="border-b border-rule">
              <td className="py-1.5">{l.label}</td><td className="text-right">{l.qty}</td><td className="text-right">{l.returnedQty}</td>
              <td className="pl-4"><input aria-label={`Return pieces of ${l.label}`} inputMode="numeric" autoFocus={i === 0}
                disabled={l.returnedQty === l.qty} value={qty[l.id] ?? ''} onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })}
                className={`w-24 rounded border bg-white px-2 py-1 disabled:opacity-50 ${l.bad ? 'border-cover' : 'border-rule'}`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {invalid && <p role="alert">You cannot return more pieces than are left on the bill.</p>}
      <div className="flex flex-wrap gap-3">
        <Field label="Date" type="date" required min={billDate} max={businessDate()} value={date} onChange={(e) => setDate(e.target.value)} />
        <Field label="Note (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {type === 'sale' && !walkIn && (
        <label className="flex gap-2"><input type="checkbox" checked={cash} onChange={(e) => setCash(e.target.checked)} /> Give cash back</label>
      )}
      {type === 'purchase' && (
        <p data-testid="return-summary">Value: {rupees(picked.reduce((t, l) => t + l.count * l.unitPaisa, 0))}. It comes off what we owe the supplier.
          If they give money back for an advance, record it on their profile as “Advance received back”.</p>
      )}
      {type === 'sale' && preview && (
        <p data-testid="return-summary" className="font-semibold">
          Return value: {rupees(preview.totalPaisa)}. Cash to give back: {rupees(preview.refundPaisa)}.
        </p>
      )}
      {type === 'sale' && !walkIn && cash && preview && preview.refundPaisa < preview.totalPaisa && (
        <p>Cash is limited to the advance this customer holds after the return. The rest comes off what they owe.</p>
      )}
      {problem && <p role="alert">{problem}</p>}
      {warning && <p role="alert" className="bg-amber-100 p-2">{warning}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>{warning ? 'Save anyway' : 'Save return'}</Button>
        <Button plain onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
