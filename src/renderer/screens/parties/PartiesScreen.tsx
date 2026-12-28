import { useEffect, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import type { PartyRow, PartyType } from '../../../shared/parties'
import { businessDate } from '../../../shared/time'
import { Button, call, useToast } from '../../ui'
import { INPUT, PANEL, balanceText } from '../purchases/common'
import { PartyForm } from './PartyForm'
import { Profile } from './Profile'

export function PartiesScreen({ type }: { type: PartyType }) {
  const [rows, setRows] = useState<PartyRow[]>()
  const [sort, setSort] = useState<'recent' | 'name'>('recent')
  const [text, setText] = useState('')
  const [open, setOpen] = useState<number | 'new'>()
  const toast = useToast()
  useEffect(() => {
    if (open === undefined) call(`${type}s.list`).then(setRows, (e: Error) => toast(e.message, true))
  }, [open])

  if (open === 'new') return <PartyForm type={type} onCancel={() => setOpen(undefined)} onSaved={setOpen} />
  if (open !== undefined) return <Profile key={open} type={type} id={open} onBack={() => setOpen(undefined)} />

  const byName = (a: PartyRow, b: PartyRow) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
  const shown = (rows ?? []).filter((r) => `${r.name} ${r.phone}`.toLowerCase().includes(text.trim().toLowerCase()))
    .sort(sort === 'name' ? byName : (a, b) => b.lastDate.localeCompare(a.lastDate) || byName(a, b))
  const monthAgo = businessDate(Date.now() - 30 * 86_400_000)
  const quiet = (r: PartyRow) => type === 'customer' && r.balancePaisa > 0 && r.lastDate < monthAgo
  const owed = (rows ?? []).reduce((t, r) => t + Math.max(0, r.balancePaisa), 0)
  const table = (items: PartyRow[], label: string) => (
    <table aria-label={label} className="w-full text-left">
      <thead><tr className="border-b border-rule">
        <th className="py-2">Name</th><th>Contact</th><th className="text-right">{type === 'supplier' ? 'We owe' : 'Owes us'}</th>
      </tr></thead>
      <tbody>
        {items.map((r) => (
          <tr key={r.id} className="cursor-pointer border-b border-rule last:border-0 hover:bg-rule" onClick={() => setOpen(r.id)}>
            {/* The button makes the row reachable by keyboard; its click reaches the row */}
            <td className="py-2"><button type="button" className="font-semibold underline">{r.name}</button></td>
            <td>{r.phone}</td><td className="text-right">{balanceText(r.balancePaisa, type)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
  const active = shown.filter((r) => !quiet(r))
  const inactive = shown.filter(quiet)
  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-wrap gap-2">
        <input autoFocus aria-label={`Search ${type}s`} placeholder="Search name or phone" value={text}
          onChange={(e) => setText(e.target.value)} className={`${INPUT} min-w-64 grow`} />
        <select aria-label="Sort by" className={INPUT} value={sort} onChange={(e) => setSort(e.target.value === 'name' ? 'name' : 'recent')}>
          <option value="recent">Most recent activity</option>
          <option value="name">Name (A to Z)</option>
        </select>
        <Button onClick={() => setOpen('new')}>New {type}</Button>
      </div>
      <p>{type === 'supplier' ? 'Total we owe' : 'Total owed to us'}: Rs. {formatMoney(owed)}</p>
      {rows && shown.length === 0 && <p>{rows.length ? `No ${type} matches the search.` : `No ${type}s yet.`}</p>}
      {active.length > 0 && <div className={PANEL}>{table(active, `${type}s`)}</div>}
      {inactive.length > 0 && (
        <section aria-label="Inactive, balance due" className={`${PANEL} space-y-2`}>
          <h2 className="font-semibold">Inactive, balance due (30+ days)</h2>
          {table(inactive, 'Inactive customers')}
        </section>
      )}
    </div>
  )
}
