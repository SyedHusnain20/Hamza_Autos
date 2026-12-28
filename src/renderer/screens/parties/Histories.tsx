import { formatMoney } from '../../../shared/money'
import type { BillRow, EarlierRecord } from '../../../shared/khata'
import type { PartyType } from '../../../shared/parties'
import { due } from '../bills/due'
import { PANEL } from '../purchases/common'

export function BillHistory({ bills, onOpen }: { bills: BillRow[]; onOpen: (id: number) => void }) {
  return (
    <section aria-label="Bill history" className={`${PANEL} space-y-2`}>
      <h2 className="text-lg font-semibold">Bill history</h2>
      {bills.length === 0 ? <p>None.</p> : (
        <table className="w-full text-left">
          <thead><tr className="border-b border-rule">
            <th className="py-2">Date</th><th>Bill</th><th className="text-right">Subtotal</th><th className="text-right">Remaining due</th>
          </tr></thead>
          <tbody>
            {bills.map((b) => (
              <tr key={b.id} className="cursor-pointer border-b border-rule hover:bg-rule" onClick={() => onOpen(b.id)}>
                <td className="py-1.5">{b.date}</td><td><button type="button" className="underline">{b.docNo}</button></td>
                <td className="text-right">{formatMoney(b.subtotalPaisa)}</td><td className="text-right">{due(b.remainingPaisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** What was saved before bills, or on the older pages. Opens the old view to reprint, return or void. */
export function EarlierRecords({ type, records, onOpen }: { type: PartyType; records: EarlierRecord[]; onOpen: (id: number) => void }) {
  if (!records.length) return null
  return (
    <section aria-label="Earlier records" className={`${PANEL} space-y-2`}>
      <h2 className="text-lg font-semibold">Earlier records</h2>
      <p className="text-sm">{type === 'customer' ? 'Sales' : 'Purchases'} that are not khata entries, so they are not on bills.</p>
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule">
          <th className="py-2">Date</th><th>Number</th><th>Items</th><th className="text-right">Total</th>
        </tr></thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.id} className={`border-b border-rule ${r.voided ? 'opacity-60' : ''}`}>
              <td className="py-1.5">{r.date}</td>
              <td><button type="button" className="underline" onClick={() => onOpen(r.id)}>{r.docNo}</button>{r.voided && ' VOID'}</td>
              <td>{r.items}</td><td className="text-right">{formatMoney(r.totalPaisa)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
