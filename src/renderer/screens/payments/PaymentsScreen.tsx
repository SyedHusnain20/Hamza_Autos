import { useEffect, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import type { PartyRow, PaymentRow } from '../../../shared/parties'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { INPUT, balanceText, money } from '../purchases/common'

const KINDS = {
  received: { label: 'Received from customer', partyType: 'customer', direction: 'in', refund: false },
  paid: { label: 'Paid to supplier', partyType: 'supplier', direction: 'out', refund: false },
  toCustomer: { label: 'Refund to customer', partyType: 'customer', direction: 'out', refund: true },
  fromSupplier: { label: 'Refund from supplier', partyType: 'supplier', direction: 'in', refund: true }
} as const
const label = (p: PaymentRow) => Object.values(KINDS).find((k) => k.partyType === p.partyType && k.direction === p.direction)!.label

function PaymentForm({ onDone }: { onDone: () => void }) {
  const [kind, setKind] = useState<keyof typeof KINDS>('received')
  const [parties, setParties] = useState<PartyRow[]>([])
  const [f, setForm] = useState({ partyId: 0, amount: '', method: 'cash' as PaymentRow['method'], date: businessDate(), note: '' })
  const [warning, setWarning] = useState('')
  const { busy, run } = useAction()
  const toast = useToast()
  const k = KINDS[kind]
  const set = (change: Partial<typeof f>) => { setForm({ ...f, ...change }); setWarning('') }
  useEffect(() => { call(`${k.partyType}s.list`, { archived: false }).then(setParties, (e: Error) => toast(e.message, true)) }, [k.partyType])
  const party = parties.find((p) => p.id === f.partyId)

  const save = () => run(async () => {
    const amountPaisa = money(f.amount, 'Amount')
    if (!party) throw new Error(`Choose the ${k.partyType}.`)
    if (!amountPaisa) throw new Error('Enter the amount.')
    const extra = amountPaisa - Math.max(0, party.balancePaisa)
    const doubts = [
      !k.refund && extra > 0 ? `Rs. ${formatMoney(extra)} is more than is due and will stay as an advance.` : '',
      f.date !== businessDate() ? `The date is ${f.date}, not today.` : ''
    ].filter(Boolean).join(' ')
    if (doubts && !warning) return setWarning(doubts)
    await call('payments.create', { direction: k.direction, partyType: k.partyType, partyId: party.id, amountPaisa,
      method: f.method, businessDate: f.date, ...(f.note.trim() && { note: f.note.trim() }) })
    toast('Payment saved')
    onDone()
  })

  return (
    <form className="max-w-md space-y-3" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <label className="block font-semibold">Type
        <select className={`${INPUT} block w-full`} value={kind} onChange={(e) => { setKind(e.target.value as keyof typeof KINDS); setParties([]); set({ partyId: 0 }) }}>
          {Object.entries(KINDS).map(([key, v]) => <option key={key} value={key}>{v.label}</option>)}
        </select></label>
      <label className="block font-semibold">{k.partyType === 'customer' ? 'Customer' : 'Supplier'}
        <select className={`${INPUT} block w-full`} value={f.partyId} onChange={(e) => set({ partyId: Number(e.target.value) })}>
          <option value={0}>Choose</option>
          {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
      {party && <p>{balanceText(party.balancePaisa, k.partyType)}</p>}
      <Field label="Amount (Rs.)" inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
      <label className="block font-semibold">Method
        <select className={`${INPUT} block w-full`} value={f.method} onChange={(e) => set({ method: e.target.value as PaymentRow['method'] })}>
          <option value="cash">Cash</option><option value="bank">Bank</option><option value="wallet">Wallet</option>
        </select></label>
      <Field label="Date" type="date" required max={businessDate()} value={f.date} onChange={(e) => set({ date: e.target.value })} />
      <Field label="Note" maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} />
      {warning && <p role="alert" className="bg-amber-100 p-2">{warning}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>{warning ? 'Save anyway' : 'Save payment'}</Button>
        <Button plain onClick={onDone}>Cancel</Button>
      </div>
    </form>
  )
}

export function PaymentsScreen() {
  const [rows, setRows] = useState<PaymentRow[]>([])
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const [voiding, setVoiding] = useState<PaymentRow>()
  const [reason, setReason] = useState('')
  const toast = useToast()
  const { busy, run } = useAction()
  const load = () => call('payments.list', { text }).then(setRows, (e: Error) => toast(e.message, true))
  useEffect(() => { if (!adding) void load() }, [text, adding])
  if (adding) return <PaymentForm onDone={() => setAdding(false)} />
  return (
    <div className="space-y-3">
      <div className="flex max-w-3xl gap-2">
        <input autoFocus aria-label="Search payments" placeholder="Search number, name or note" className={`${INPUT} grow`} value={text} onChange={(e) => setText(e.target.value)} />
        <Button onClick={() => setAdding(true)}>New payment</Button>
      </div>
      {voiding && (
        <div className="max-w-xl space-y-2 rounded border border-cover p-4">
          <p>Void {voiding.docNo}, Rs. {formatMoney(voiding.amountPaisa)}, {voiding.party}?</p>
          {voiding.bill && voiding.direction === 'in' && <p className="bg-amber-100 p-2">This money was received on bill {voiding.bill}. A reprinted bill will still show it as Paid.</p>}
          <Field label="Reason" value={reason} maxLength={200} autoFocus onChange={(e) => setReason(e.target.value)} />
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => void run(async () => {
              if (!reason.trim()) throw new Error('Write the reason.')
              await call('payments.void', { id: voiding.id, reason })
              setVoiding(undefined)
              await load()
            }, 'Payment voided')}>Void this payment</Button>
            <Button plain onClick={() => setVoiding(undefined)}>Keep it</Button>
          </div>
        </div>
      )}
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule"><th className="py-2">Date</th><th>Number</th><th>Type</th><th>Name</th><th>Method</th><th>Note</th><th className="text-right">Amount</th><th /></tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} className="border-b border-rule">
              <td className="py-1.5">{p.date}</td><td>{p.docNo}</td><td>{label(p)}</td><td>{p.party}</td><td>{p.method}</td>
              <td>{[p.bill, p.note].filter(Boolean).join(', ')}</td><td className="text-right">{formatMoney(p.amountPaisa)}</td>
              <td className="text-right">{p.voided ? <span className="text-cover">VOID</span>
                : !p.ofReturn && !p.walkIn && <button className="underline" aria-label={`Void ${p.docNo}`} onClick={() => { setVoiding(p); setReason('') }}>Void</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
