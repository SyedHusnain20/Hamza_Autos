import { useEffect, useState } from 'react'
import type { ExpenseRow } from '../../../shared/ledger'
import { formatMoney } from '../../../shared/money'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { METHOD_NAMES } from '../ledger/common'
import { INPUT } from '../purchases/common'
import { Categories } from './Categories'
import { ExpenseForm } from './ExpenseForm'

export function ExpensesScreen() {
  const [rows, setRows] = useState<ExpenseRow[]>([])
  const [filter, setFilter] = useState({ text: '', from: '', to: '' })
  const [view, setView] = useState<'list' | 'new' | 'categories'>('list')
  const [voiding, setVoiding] = useState<ExpenseRow>()
  const [reason, setReason] = useState('')
  const toast = useToast()
  const { busy, run } = useAction()
  const load = () => call('expenses.list', { text: filter.text, ...(filter.from && { from: filter.from }), ...(filter.to && { to: filter.to }) })
    .then(setRows, (e: Error) => toast(e.message, true))
  useEffect(() => { if (view === 'list') void load() }, [filter, view])

  if (view === 'new') return <ExpenseForm onDone={() => setView('list')} />
  if (view === 'categories') return <Categories onBack={() => setView('list')} />
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input autoFocus aria-label="Search expenses" placeholder="Search number, category or note" className={`${INPUT} w-72`}
          value={filter.text} onChange={(e) => setFilter({ ...filter, text: e.target.value })} />
        <label>From <input type="date" className={INPUT} value={filter.from} onChange={(e) => setFilter({ ...filter, from: e.target.value })} /></label>
        <label>To <input type="date" className={INPUT} value={filter.to} onChange={(e) => setFilter({ ...filter, to: e.target.value })} /></label>
        <Button onClick={() => { setVoiding(undefined); setView('new') }}>New expense</Button>
        <Button plain onClick={() => { setVoiding(undefined); setView('categories') }}>Categories</Button>
      </div>
      {voiding && (
        <div className="max-w-xl space-y-2 rounded border border-cover p-4">
          <p>Void {voiding.docNo}, Rs. {formatMoney(voiding.amountPaisa)}, {voiding.category}?</p>
          <Field label="Reason" value={reason} maxLength={200} autoFocus onChange={(e) => setReason(e.target.value)} />
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => void run(async () => {
              if (!reason.trim()) throw new Error('Write the reason.')
              await call('expenses.void', { id: voiding.id, reason })
              setVoiding(undefined)
              await load()
            }, 'Expense voided')}>Void this expense</Button>
            <Button plain onClick={() => setVoiding(undefined)}>Keep it</Button>
          </div>
        </div>
      )}
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule"><th className="py-2">Date</th><th>Number</th><th>Category</th><th>Method</th><th>Note</th><th className="text-right">Amount</th><th /></tr></thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id} className="border-b border-rule">
              <td className="py-1.5">{e.date}</td><td>{e.docNo}</td><td>{e.category}</td><td>{METHOD_NAMES[e.method]}</td>
              <td>{e.note}</td><td className="text-right">{formatMoney(e.amountPaisa)}</td>
              <td className="text-right">{e.voided ? <span className="text-cover">VOID</span>
                : <button type="button" className="underline" aria-label={`Void ${e.docNo}`} onClick={() => { setVoiding(e); setReason('') }}>Void</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
