import type { ReactNode } from 'react'
import type { MoveRow } from '../../../shared/ledger'
import { formatMoney } from '../../../shared/money'

export const rupees = (paisa: number) => `Rs. ${formatMoney(paisa)}`
export const METHOD_NAMES = { cash: 'Cash', bank: 'Bank', wallet: 'Wallet' } as const

export const MOVE_NAMES = { transfer: 'Transfer', owner_took: 'Owner took money', owner_added: 'Owner added money' } as const
export const movePath = (m: MoveRow) =>
  [m.from && `from ${METHOD_NAMES[m.from]}`, m.to && `to ${METHOD_NAMES[m.to]}`].filter(Boolean).join(' ')

export interface Column<T> { head: string; cell: (row: T) => ReactNode; right?: boolean }

/** A titled list from the day book. Voided rows stay, marked, and are greyed. */
export function Listing<T extends { docNo: string; voided: boolean }>({ title, rows, columns }:
  { title: string; rows: T[]; columns: Column<T>[] }) {
  const side = (c: Column<T>) => (c.right ? 'px-2 text-right' : 'px-2')
  return (
    <section aria-label={title}>
      <h2 className="mb-1 text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? <p>None.</p> : (
        <table className="w-full text-left">
          <thead><tr className="border-b border-rule">
            <th className="w-32 py-1">Number</th>{columns.map((c) => <th key={c.head} className={side(c)}>{c.head}</th>)}<th className="w-14" />
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.docNo} className={`border-b border-rule ${r.voided ? 'opacity-60' : ''}`}>
                <td className="py-1.5">{r.docNo}</td>{columns.map((c) => <td key={c.head} className={side(c)}>{c.cell(r)}</td>)}
                <td className="text-right text-cover">{r.voided ? 'VOID' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
