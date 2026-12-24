import { useEffect, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import type { Statement, SupplierDetail, SupplierRow } from '../../../shared/purchases'
import { Button, call, useAction, useToast } from '../../ui'
import { INPUT, balanceText } from './common'
import { SupplierForm } from './SupplierForm'

const KIND: Record<string, string> = { PU: 'Purchase', PV: 'Paid', RC: 'Refund received', PR: 'Returned goods' }

function Khata({ id, onBack }: { id: number; onBack: () => void }) {
  const [data, setData] = useState<{ supplier: SupplierDetail; statement: Statement }>()
  const [editing, setEditing] = useState(false)
  const toast = useToast()
  const { run } = useAction()
  const load = async () => setData({ supplier: await call('suppliers.get', { id }), statement: await call('suppliers.statement', { id }) })
  useEffect(() => { load().catch((e: Error) => toast(e.message, true)) }, [id])
  if (!data) return null
  const { supplier, statement } = data
  if (editing) return <SupplierForm supplier={supplier} onCancel={() => setEditing(false)}
    onSaved={() => { setEditing(false); void load() }} />
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h2 className="text-lg font-semibold">{supplier.name}</h2>
          <p>{[supplier.phone, supplier.address].filter(Boolean).join(', ')}</p>
          <p className="font-semibold" data-testid="balance">{balanceText(supplier.balancePaisa)}</p>
        </div>
        <Button plain onClick={() => setEditing(true)}>Edit</Button>
        <Button plain onClick={() => void run(async () => {
          await call('suppliers.archive', { id, archived: !supplier.archived })
          await load()
        }, supplier.archived ? 'Supplier restored' : 'Supplier archived')}>{supplier.archived ? 'Restore' : 'Archive'}</Button>
        <Button plain onClick={onBack}>Back to suppliers</Button>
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
              <td className="py-1.5">{r.date}</td><td>{KIND[r.docNo.slice(0, 2)] ?? ''}</td><td>{r.docNo}</td>
              <td className="text-right">{r.amount > 0 ? '+' : ''}{formatMoney(r.amount)}</td>
              <td className="text-right">{formatMoney(r.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function SuppliersScreen() {
  const [rows, setRows] = useState<SupplierRow[]>([])
  const [archived, setArchived] = useState(false)
  const [text, setText] = useState('')
  const [open, setOpen] = useState<number | 'new'>()
  const toast = useToast()
  useEffect(() => {
    if (open === undefined) call('suppliers.list', { archived }).then(setRows, (e: Error) => toast(e.message, true))
  }, [archived, open])

  if (open === 'new') return <SupplierForm onCancel={() => setOpen(undefined)} onSaved={setOpen} />
  if (open !== undefined) return <Khata id={open} onBack={() => setOpen(undefined)} />
  const shown = rows.filter((r) => `${r.name} ${r.phone}`.toLowerCase().includes(text.trim().toLowerCase()))
  const owed = rows.reduce((t, r) => t + Math.max(0, r.balancePaisa), 0)
  return (
    <div className="max-w-3xl space-y-3">
      <div className="flex gap-2">
        <input autoFocus aria-label="Search suppliers" placeholder="Search name or phone" value={text}
          onChange={(e) => setText(e.target.value)} className={`${INPUT} grow`} />
        <Button onClick={() => setOpen('new')}>New supplier</Button>
      </div>
      <label className="flex gap-1"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Archived</label>
      <p>Total we owe: Rs. {formatMoney(owed)}</p>
      <ul className="border-t border-rule">
        {shown.map((r) => (
          <li key={r.id} className="border-b border-rule">
            <button type="button" className="flex w-full gap-4 py-2 text-left hover:bg-rule" onClick={() => setOpen(r.id)}>
              <span className="grow font-semibold">{r.name}</span><span>{r.phone}</span>
              <span className="w-64 text-right">{balanceText(r.balancePaisa)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
