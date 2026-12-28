import { useState } from 'react'
import { formatMoney } from '../../../shared/money'
import type { KhataPayment, Method } from '../../../shared/khata'
import type { PartyType } from '../../../shared/parties'
import { businessDate } from '../../../shared/time'
import { Button, call, useAction, useToast } from '../../ui'
import { METHOD_NAMES, rupees } from '../ledger/common'
import { INPUT, PANEL, money } from '../purchases/common'
import { useAsk } from './ask'

const kind = (type: PartyType, p: KhataPayment) =>
  p.advanceBack ? (type === 'customer' ? 'Advance given back' : 'Advance received back') : ''

function EditRow({ payment, balance, onDone, onCancel }: { payment: KhataPayment; balance: number; onDone: () => void; onCancel: () => void }) {
  const [amount, setAmount] = useState(formatMoney(payment.amountPaisa))
  const [method, setMethod] = useState<Method>(payment.method)
  const [date, setDate] = useState(payment.date)
  const ask = useAsk()
  const toast = useToast()
  const { busy, run } = useAction()
  const key = JSON.stringify([amount, method, date])
  const question = ask.question(key)
  const save = () => void run(async () => {
    const amountPaisa = money(amount, 'Amount')
    if (!amountPaisa) throw new Error('Enter the amount.')
    // What is due without this payment
    const extra = amountPaisa - Math.max(0, balance + payment.amountPaisa)
    const doubts = [!payment.advanceBack && extra > 0 && `Rs. ${formatMoney(extra)} is more than is due and will stay as an advance.`,
      date !== payment.date && date !== businessDate() && `The date is ${date}, not today.`]
    await ask.attempt(key, doubts, async () => {
      await call('khata.editPayment', { id: payment.id, amountPaisa, method, businessDate: date })
      toast('Payment changed')
      onDone()
    })
  })
  return (
    <tr className="border-b border-rule bg-amber-50 align-top" onKeyDown={(e) => {
      if (e.key === 'Escape') onCancel()
      if (e.key === 'Enter' && !e.repeat && e.target instanceof HTMLInputElement) save()
    }}>
      <td />
      <td className="py-1.5"><input aria-label="Payment date" type="date" max={businessDate()} value={date} className={INPUT} onChange={(e) => setDate(e.target.value)} /></td>
      <td className="py-1.5">
        <select aria-label="Payment method" value={method} className={INPUT} onChange={(e) => setMethod(e.target.value as Method)}>
          {Object.entries(METHOD_NAMES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
        {question && <p role="alert" className="bg-amber-100 p-2">{question}</p>}
      </td>
      <td className="py-1.5 text-right"><input aria-label="Payment amount" inputMode="decimal" autoFocus value={amount} className={`${INPUT} w-28`} onChange={(e) => setAmount(e.target.value)} /></td>
      <td className="space-x-2 py-1.5 text-right whitespace-nowrap">
        <Button disabled={busy} onClick={save}>{question ? 'Save anyway' : 'Save'}</Button>
        <Button plain onClick={onCancel}>Cancel</Button>
      </td>
    </tr>
  )
}

export function UnbilledPayments({ type, payments, balance, ticked, onTick, onChanged }: {
  type: PartyType; payments: KhataPayment[]; balance: number
  ticked: (id: number) => boolean; onTick: (id: number) => void; onChanged: () => void
}) {
  const [editing, setEditing] = useState<number>()
  const [deleting, setDeleting] = useState<KhataPayment>()
  const { busy, run } = useAction()
  const sum = (advanceBack: boolean) => payments.filter((p) => p.advanceBack === advanceBack).reduce((t, p) => t + p.amountPaisa, 0)
  return (
    <section aria-label="Payments (unbilled)" className={`${PANEL} space-y-2`}>
      <h2 className="text-lg font-semibold">Payments (unbilled)</h2>
      {deleting && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded border border-cover bg-amber-100 p-3">
          <span className="mr-auto">Delete the payment of {rupees(deleting.amountPaisa)}, {deleting.date}?</span>
          <Button disabled={busy} onClick={() => void run(async () => {
            try { await call('khata.deletePayment', { id: deleting.id }) } finally { setDeleting(undefined) }
            onChanged()
          }, 'Payment deleted')}>Yes, delete</Button>
          <Button plain onClick={() => setDeleting(undefined)}>No</Button>
        </div>
      )}
      {payments.length === 0 ? <p>None.</p> : (
        <table className="w-full text-left">
          <thead><tr className="border-b border-rule">
            <th className="w-8" /><th className="py-2">Date</th><th>Method</th><th className="text-right">Amount</th><th />
          </tr></thead>
          <tbody>
            {payments.map((p) => editing === p.id ? (
              <EditRow key={p.id} payment={p} balance={balance} onCancel={() => setEditing(undefined)} onDone={() => { setEditing(undefined); onChanged() }} />
            ) : (
              <tr key={p.id} className="border-b border-rule">
                <td><input type="checkbox" aria-label={`Select ${p.docNo}`} checked={ticked(p.id)} onChange={() => onTick(p.id)} /></td>
                <td className="py-1.5">{p.date}</td>
                <td>{METHOD_NAMES[p.method]}{(kind(type, p) || p.note) && <span className="block text-sm">{[kind(type, p), p.note].filter(Boolean).join(' · ')}</span>}</td>
                <td className="text-right">{formatMoney(p.amountPaisa)}</td>
                <td className="space-x-3 text-right">
                  <button type="button" className="underline" aria-label={`Edit ${p.docNo}`} onClick={() => setEditing(p.id)}>Edit</button>
                  <button type="button" className="underline" aria-label={`Delete ${p.docNo}`} onClick={() => setDeleting(p)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td /><td className="py-1.5 font-semibold" colSpan={2}>Unbilled payments</td><td className="text-right font-semibold">{formatMoney(sum(false))}</td><td /></tr>
            {sum(true) > 0 && <tr><td /><td className="py-1.5 font-semibold" colSpan={2}>{type === 'customer' ? 'Advance given back' : 'Advance received back'}</td>
              <td className="text-right font-semibold">{formatMoney(sum(true))}</td><td /></tr>}
          </tfoot>
        </table>
      )}
    </section>
  )
}
