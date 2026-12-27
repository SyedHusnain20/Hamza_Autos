import { useEffect, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import type { PartyRow, PartyType } from '../../../shared/parties'
import { businessDate } from '../../../shared/time'
import { Button, call, useToast } from '../../ui'
import { INPUT, balanceText } from '../purchases/common'
import { PartyForm } from './PartyForm'
import { Profile } from './Profile'

export function PartiesScreen({ type }: { type: PartyType }) {
  const [rows, setRows] = useState<PartyRow[]>([])
  const [text, setText] = useState('')
  const [open, setOpen] = useState<number | 'new'>()
  const toast = useToast()
  useEffect(() => {
    if (open === undefined) call(`${type}s.list`).then(setRows, (e: Error) => toast(e.message, true))
  }, [open])

  if (open === 'new') return <PartyForm type={type} onCancel={() => setOpen(undefined)} onSaved={setOpen} />
  if (open !== undefined) return <Profile key={open} type={type} id={open} onBack={() => setOpen(undefined)} />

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
      <p>{type === 'supplier' ? 'Total we owe' : 'Total owed to us'}: Rs. {formatMoney(owed)}</p>
      {list(shown.filter((r) => !quiet(r)))}
      {inactive.length > 0 && <><h2 className="pt-3 font-semibold">Inactive, balance due (30+ days)</h2>{list(inactive)}</>}
    </div>
  )
}
