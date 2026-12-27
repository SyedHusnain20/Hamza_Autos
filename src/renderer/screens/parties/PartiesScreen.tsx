import { useEffect, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import { ENTRY, type PartyDetail, PartyPayment, PartyRow, PartyType } from '../../../shared/parties'
import type { Statement } from '../../../shared/purchases'
import { businessDate } from '../../../shared/time'
import { Button, call, useAction, useToast } from '../../ui'
import { INPUT, balanceText } from '../purchases/common'
import { PartyForm } from './PartyForm'
import { PaymentHistory } from './PaymentHistory'
import { PaymentPanel } from './PaymentPanel'

function Khata({ type, id, onBack }: { type: PartyType; id: number; onBack: () => void }) {
  const [data, setData] = useState<{ party: PartyDetail; payments: PartyPayment[] }>()
  const [statement, setStatement] = useState<Statement>()
  const [editing, setEditing] = useState(false)
  const [range, setRange] = useState({ from: '', to: '' })
  // Bumped after any change, so the balance and lists are read again
  const [changes, setChanges] = useState(0)
  const toast = useToast()
  const { busy, run } = useAction()
  const dates = { ...(range.from && { from: range.from }), ...(range.to && { to: range.to }) }
  const doc = { type, id, ...dates }
  const reload = () => setChanges((n) => n + 1)
  const failed = (e: Error) => toast(e.message, true)
  // Loaded apart from the statement: a wrong date range must never leave an old balance on screen
  useEffect(() => {
    Promise.all([call(`${type}s.get`, { id }), call('payments.ofParty', { type, id })])
      .then(([party, payments]) => setData({ party, payments }), failed)
  }, [id, changes])
  useEffect(() => { call(`${type}s.statement`, { id, ...dates }).then(setStatement, failed) }, [id, range, changes])
  if (!data || !statement) return null
  const { party, payments } = data
  if (editing) return <PartyForm type={type} party={party} onCancel={() => setEditing(false)}
    onSaved={() => { setEditing(false); reload() }} />
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h2 className="text-lg font-semibold">{party.name}</h2>
          <p>{[party.phone, party.address].filter(Boolean).join(', ')}</p>
          <p className="font-semibold" data-testid="balance">{balanceText(party.balancePaisa, type)}</p>
        </div>
        <Button plain onClick={() => setEditing(true)}>Edit</Button>
        <Button plain onClick={() => void run(async () => {
          await call(`${type}s.archive`, { id, archived: !party.archived })
          reload()
        }, party.archived ? 'Restored' : 'Archived')}>{party.archived ? 'Restore' : 'Archive'}</Button>
        <Button plain onClick={onBack}>Back to {type}s</Button>
      </div>
      <PaymentPanel type={type} party={party} onSaved={reload} />
      <PaymentHistory type={type} payments={payments} onDeleted={reload} />
      <h2 className="text-lg font-semibold">Statement</h2>
      <div className="flex flex-wrap items-end gap-2">
        {(['from', 'to'] as const).map((k) => <label key={k}>{k === 'from' ? 'From' : 'To'} <input type="date" className={INPUT} value={range[k]}
          onChange={(e) => setRange({ ...range, [k]: e.target.value })} /></label>)}
        <Button disabled={busy} onClick={() => void run(() => call('statements.print', doc))}>Print statement</Button>
        <Button plain disabled={busy} onClick={() => void run(async () => { const file = await call('statements.pdf', doc); if (file) toast(`Saved ${file}`) })}>Save PDF</Button>
        <Button plain disabled={busy} onClick={() => void run(() => call('statements.png', doc), 'Picture copied. Paste it in WhatsApp with Ctrl+V.')}>Copy as picture</Button>
      </div>
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule">
          <th className="py-2">Date</th><th>Entry</th><th>Number</th><th className="text-right">Amount</th><th className="text-right">Balance</th>
        </tr></thead>
        <tbody>
          <tr className="border-b border-rule"><td className="py-1.5">-</td><td>Opening balance</td><td /><td />
            <td className="text-right">{formatMoney(statement.opening)}</td></tr>
          {statement.rows.map((r) => (
            <tr key={r.docNo} className="border-b border-rule">
              <td className="py-1.5">{r.date}</td><td>{ENTRY[type][r.docNo.slice(0, 2)] ?? ''}{r.method ? ` (${r.method})` : ''}</td><td>{r.docNo}</td>
              <td className="text-right">{r.amount > 0 ? '+' : ''}{formatMoney(r.amount)}</td>
              <td className="text-right">{formatMoney(r.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PartiesScreen({ type }: { type: PartyType }) {
  const [rows, setRows] = useState<PartyRow[]>([])
  const [archived, setArchived] = useState(false)
  const [text, setText] = useState('')
  const [open, setOpen] = useState<number | 'new'>()
  const toast = useToast()
  useEffect(() => {
    if (open === undefined) call(`${type}s.list`, { archived }).then(setRows, (e: Error) => toast(e.message, true))
  }, [archived, open])

  if (open === 'new') return <PartyForm type={type} onCancel={() => setOpen(undefined)} onSaved={setOpen} />
  if (open !== undefined) return <Khata type={type} id={open} onBack={() => setOpen(undefined)} />

  // Most recent activity first
  const shown = rows.filter((r) => `${r.name} ${r.phone}`.toLowerCase().includes(text.trim().toLowerCase()))
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate))
  const monthAgo = businessDate(Date.now() - 30 * 86_400_000)
  const quiet = (r: PartyRow) => type === 'customer' && r.balancePaisa > 0 && r.lastDate < monthAgo
  const owed = rows.reduce((t, r) => t + Math.max(0, r.balancePaisa), 0)
  const list = (items: PartyRow[]) => (
    <ul className="border-t border-rule">
      {items.map((r) => (
        <li key={r.id} className="border-b border-rule">
          <button type="button" className="flex w-full gap-4 py-2 text-left hover:bg-rule" onClick={() => setOpen(r.id)}>
            <span className="grow font-semibold">{r.name}</span><span>{r.phone}</span>
            <span className="w-64 text-right">{balanceText(r.balancePaisa, type)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
  const inactive = shown.filter(quiet)
  return (
    <div className="max-w-3xl space-y-3">
      <div className="flex gap-2">
        <input autoFocus aria-label={`Search ${type}s`} placeholder="Search name or phone" value={text}
          onChange={(e) => setText(e.target.value)} className={`${INPUT} grow`} />
        <Button onClick={() => setOpen('new')}>New {type}</Button>
      </div>
      <label className="flex gap-1"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Archived</label>
      <p>{type === 'supplier' ? 'Total we owe' : 'Total owed to us'}: Rs. {formatMoney(owed)}</p>
      {list(shown.filter((r) => !quiet(r)))}
      {inactive.length > 0 && <><h2 className="pt-3 font-semibold">Inactive, balance due (30+ days)</h2>{list(inactive)}</>}
    </div>
  )
}
