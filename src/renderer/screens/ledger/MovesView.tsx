import { useEffect, useState, type FormEvent } from 'react'
import type { Method, MoveKind, MoveRow } from '../../../shared/ledger'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { INPUT, money } from '../purchases/common'
import { VoidBox } from '../VoidBox'
import { METHOD_NAMES, MOVE_NAMES, movePath, rupees } from './common'

function MethodSelect({ label, value, onChange }: { label: string; value: Method; onChange: (m: Method) => void }) {
  return (
    <label className="block font-semibold">{label}
      <select className={`${INPUT} block w-full`} value={value} onChange={(e) => onChange(e.target.value as Method)}>
        {Object.entries(METHOD_NAMES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
  )
}

function MoveForm({ onDone }: { onDone: () => void }) {
  const [f, setForm] = useState({ kind: 'transfer' as MoveKind, from: 'cash' as Method, to: 'bank' as Method, amount: '', date: businessDate(), note: '' })
  const [warning, setWarning] = useState('')
  const { busy, run } = useAction()
  const toast = useToast()
  const set = (change: Partial<typeof f>) => { setForm({ ...f, ...change }); setWarning('') }
  const takes = f.kind !== 'owner_added'
  const gives = f.kind !== 'owner_took'

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      const amountPaisa = money(f.amount, 'Amount')
      if (!amountPaisa) throw new Error('Enter the amount.')
      if (f.kind === 'transfer' && f.from === f.to) throw new Error('Choose two different places.')
      const held = takes ? (await call('ledger.balances'))[f.from] : 0
      const doubts = [
        takes && amountPaisa > held ? `This is more than the ${rupees(held)} shown in ${METHOD_NAMES[f.from].toLowerCase()}.` : '',
        f.date !== businessDate() ? `The date is ${f.date}, not today.` : ''
      ].filter(Boolean).join(' ')
      if (doubts && doubts !== warning) return setWarning(doubts)
      await call('moves.create', { kind: f.kind, amountPaisa, businessDate: f.date,
        ...(takes && { fromMethod: f.from }), ...(gives && { toMethod: f.to }), ...(f.note.trim() && { note: f.note.trim() }) })
      toast('Saved')
      onDone()
    })
  }

  return (
    <form className="max-w-md space-y-3" onSubmit={save}>
      <label className="block font-semibold">What happened
        <select autoFocus className={`${INPUT} block w-full`} value={f.kind} onChange={(e) => set({ kind: e.target.value as MoveKind })}>
          {Object.entries(MOVE_NAMES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>
      {takes && <MethodSelect label="From" value={f.from} onChange={(from) => set({ from })} />}
      {gives && <MethodSelect label="To" value={f.to} onChange={(to) => set({ to })} />}
      <Field label="Amount (Rs.)" inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
      <Field label="Date" type="date" required max={businessDate()} value={f.date} onChange={(e) => set({ date: e.target.value })} />
      <Field label="Note" maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} />
      {warning && <p role="alert" className="bg-amber-100 p-2">{warning}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>{warning ? 'Save anyway' : 'Save entry'}</Button>
        <Button plain onClick={onDone}>Cancel</Button>
      </div>
    </form>
  )
}

export function MovesView() {
  const [rows, setRows] = useState<MoveRow[]>([])
  const [adding, setAdding] = useState(false)
  const [voiding, setVoiding] = useState<MoveRow>()
  const toast = useToast()
  const load = () => call('moves.list').then(setRows, (e: Error) => toast(e.message, true))
  useEffect(() => { if (!adding) void load() }, [adding])
  if (adding) return <MoveForm onDone={() => setAdding(false)} />
  return (
    <div className="space-y-3">
      <p>Money moved between cash, bank and wallet, or taken or added by the owner. It does not change profit.</p>
      <Button onClick={() => setAdding(true)}>New entry</Button>
      {voiding && (
        <VoidBox action="Void this entry" done="Entry voided" onCancel={() => setVoiding(undefined)}
          onVoid={async (reason) => { await call('moves.void', { id: voiding.id, reason }); setVoiding(undefined); await load() }}>
          <p>Void {voiding.docNo}, {rupees(voiding.amountPaisa)}? The money figures for that day and later will change.</p>
        </VoidBox>
      )}
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule"><th className="py-2">Date</th><th>Number</th><th>Type</th><th>Where</th><th>Note</th><th className="text-right">Amount</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={`border-b border-rule ${r.voided ? 'opacity-60' : ''}`}>
              <td className="py-1.5">{r.date}</td><td>{r.docNo}</td><td>{MOVE_NAMES[r.kind]}</td><td>{movePath(r)}</td><td>{r.note}</td>
              <td className="text-right">{rupees(r.amountPaisa)}</td>
              <td className="text-right">{r.voided ? <span className="text-cover">VOID</span>
                : <button type="button" className="underline" aria-label={`Void ${r.docNo}`} onClick={() => setVoiding(r)}>Void</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>No entries yet.</p>}
    </div>
  )
}
