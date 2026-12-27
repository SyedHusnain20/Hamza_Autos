import { useRef, useState, type FormEvent } from 'react'
import type { Method } from '../../../shared/ledger'
import { formatMoney } from '../../../shared/money'
import type { PartyDetail, PartyType } from '../../../shared/parties'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { METHOD_NAMES, rupees } from '../ledger/common'
import { INPUT, money } from '../purchases/common'

const empty = () => ({ amount: '', method: 'cash' as Method, date: businessDate(), note: '' })

/** Money paid by a customer or to a supplier, or an advance given back. */
export function PaymentPanel({ type, party, onSaved }: { type: PartyType; party: PartyDetail; onSaved: () => void }) {
  const [f, setForm] = useState(empty)
  const [back, setBack] = useState(false)
  const [warning, setWarning] = useState('')
  const amountBox = useRef<HTMLDivElement>(null)
  const { busy, run } = useAction()
  const toast = useToast()
  const customer = type === 'customer'
  const due = Math.max(0, party.balancePaisa)
  const advance = Math.max(0, -party.balancePaisa)
  // Once the advance is used up, the form falls back to an ordinary payment
  const giveBack = back && advance > 0
  const set = (change: Partial<typeof f>) => { setForm({ ...f, ...change }); setWarning('') }

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      const amountPaisa = money(f.amount, 'Amount')
      if (!amountPaisa) throw new Error('Enter the amount.')
      const extra = amountPaisa - due
      const doubts = [
        !giveBack && extra > 0 ? `Rs. ${formatMoney(extra)} is more than is due and will stay as an advance.` : '',
        f.date !== businessDate() ? `The date is ${f.date}, not today.` : ''
      ].filter(Boolean).join(' ')
      // Compared by text, so a warning that no longer matches the figures is shown again
      if (doubts && doubts !== warning) return setWarning(doubts)
      await call('payments.create', { direction: customer !== giveBack ? 'in' : 'out', partyType: type, partyId: party.id,
        amountPaisa, method: f.method, businessDate: f.date, ...(f.note.trim() && { note: f.note.trim() }) })
      toast('Payment saved')
      setForm(empty())
      setBack(false)
      setWarning('')
      amountBox.current?.querySelector('input')?.focus()
      onSaved()
    })
  }

  return (
    <section aria-label="Make a payment" className="rounded border border-rule bg-white p-4">
      <form className="space-y-3" onSubmit={save}>
        <h2 className="text-lg font-semibold">Make a payment</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="block">
            <span className="mb-1 block font-semibold">Type</span>
            <select className={`${INPUT} w-full py-2`} value={giveBack ? 'back' : 'pay'}
              onChange={(e) => { setBack(e.target.value === 'back'); setWarning('') }}>
              <option value="pay">{customer ? 'Payment received' : 'Payment made'}</option>
              {advance > 0 && <option value="back">{customer ? 'Give advance back' : 'Advance received back'}</option>}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block font-semibold">Method</span>
            <select className={`${INPUT} w-full py-2`} value={f.method} onChange={(e) => set({ method: e.target.value as Method })}>
              {Object.entries(METHOD_NAMES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
          <Field label="Date" type="date" required max={businessDate()} value={f.date} onChange={(e) => set({ date: e.target.value })} />
          <div ref={amountBox}>
            <Field label="Amount (Rs.)" inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <Field label="Note (optional)" maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} />
          </div>
        </div>
        <p data-testid="payment-hint">
          {giveBack ? `The advance is ${rupees(advance)}. You can ${customer ? 'give back' : 'take back'} up to this.`
            : due > 0 ? `Current due is ${rupees(due)}. Entering an amount reduces it right away.`
            : 'A payment here will create an advance.'}
        </p>
        {warning && <p role="alert" className="bg-amber-100 p-2">{warning}</p>}
        <Button type="submit" disabled={busy}>{warning ? 'Save anyway' : 'Record payment'}</Button>
      </form>
    </section>
  )
}
