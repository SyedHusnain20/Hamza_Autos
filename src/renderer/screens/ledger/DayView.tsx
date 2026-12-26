import { useEffect, useState } from 'react'
import { ADJUSTMENT_REASONS } from '../../../shared/items'
import type { Day } from '../../../shared/ledger'
import { formatMoney } from '../../../shared/money'
import { businessDate } from '../../../shared/time'
import { Button, call, useToast } from '../../ui'
import { INPUT } from '../purchases/common'
import { CloseDay } from './CloseDay'
import { Listing, METHOD_NAMES, MOVE_NAMES, movePath, rupees, type Column } from './common'

const REASONS: Record<string, string> = ADJUSTMENT_REASONS
const shift = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10)

type Payment = Day['payments'][number]
const paymentColumns: Column<Payment>[] = [
  { head: 'Name', cell: (p) => `${p.party}${p.refund ? ' (refund)' : ''}` },
  { head: 'Bill', cell: (p) => p.bill },
  { head: 'Method', cell: (p) => METHOD_NAMES[p.method] },
  { head: 'Amount', cell: (p) => formatMoney(p.amount), right: true }
]

export function DayView() {
  const today = businessDate()
  const [date, setDate] = useState(today)
  const [day, setDay] = useState<Day>()
  const toast = useToast()
  const load = () => call('ledger.day', { date }).then(setDay, (e: Error) => toast(e.message, true))
  useEffect(() => { void load() }, [date])

  const t = day?.totals
  const tiles = t ? [
    [`Sales (${t.salesCount})`, t.sales], ['Received', t.received], ['Credit given', t.creditGiven], ['Purchases', t.purchases],
    ['Paid to suppliers', t.paidToSuppliers], ['Sale returns', t.saleReturns], ['Purchase returns', t.purchaseReturns],
    ['Refunds to customers', t.customerRefunds], ['Refunds from suppliers', t.supplierRefunds], ['Expenses', t.expenses],
    ['Stock loss', t.stockLoss], ['Gross profit', t.grossProfit], ['Net profit', t.netProfit]
  ] as const : []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button plain onClick={() => setDate(shift(date, -1))}>Previous day</Button>
        <input type="date" aria-label="Day" className={INPUT} value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <Button plain disabled={date >= today} onClick={() => setDate(shift(date, 1))}>Next day</Button>
        {date !== today && <Button plain onClick={() => setDate(today)}>Today</Button>}
      </div>
      {/* Nothing is shown until the chosen date has loaded, so figures never sit under the wrong date */}
      {day && day.date === date && (
        <>
          {day.beforeGoLive && <p role="alert" className="bg-amber-100 p-2">This date is before the first day of use.</p>}
          <ul className="grid max-w-5xl grid-cols-5 gap-2">
            {tiles.map(([name, value]) => (
              <li key={name} className="rounded border border-rule bg-white px-3 py-2" data-testid={name.replace(/ \(.*/, '')}>
                <p className="text-sm">{name}</p><p className="text-lg font-semibold">{formatMoney(value)}</p>
              </li>
            ))}
          </ul>
          <section aria-label="Money">
            <h2 className="mb-1 text-lg font-semibold">Money</h2>
            <table className="w-full max-w-2xl text-right">
              <thead><tr className="border-b border-rule"><th className="py-1 text-left" /><th>Opening</th><th>In</th><th>Out</th><th>Closing</th></tr></thead>
              <tbody>
                {day.cash.map((c) => (
                  <tr key={c.method} className="border-b border-rule">
                    <th className="py-1.5 text-left">{METHOD_NAMES[c.method]}</th>
                    <td>{formatMoney(c.opening)}</td><td>{formatMoney(c.in)}</td><td>{formatMoney(c.out)}</td><td className="font-semibold">{formatMoney(c.closing)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {!day.beforeGoLive && <CloseDay key={date} day={day} onSaved={load} />}
          <Listing title="Sales" rows={day.sales} columns={[
            { head: 'Customer', cell: (r) => r.customer },
            { head: 'Total', cell: (r) => rupees(r.total), right: true },
            { head: 'Received', cell: (r) => formatMoney(r.received), right: true },
            { head: 'Profit', cell: (r) => formatMoney(r.profit), right: true }
          ]} />
          <Listing title="Purchases" rows={day.purchases} columns={[
            { head: 'Supplier', cell: (r) => r.supplier },
            { head: 'Total', cell: (r) => rupees(r.total), right: true },
            { head: 'Paid', cell: (r) => formatMoney(r.paid), right: true }
          ]} />
          <Listing title="Money in" rows={day.payments.filter((p) => p.direction === 'in')} columns={paymentColumns} />
          <Listing title="Money out" rows={day.payments.filter((p) => p.direction === 'out')} columns={paymentColumns} />
          <Listing title="Expenses" rows={day.expenses} columns={[
            { head: 'Category', cell: (r) => r.category },
            { head: 'Note', cell: (r) => r.note },
            { head: 'Method', cell: (r) => METHOD_NAMES[r.method] },
            { head: 'Amount', cell: (r) => formatMoney(r.amount), right: true }
          ]} />
          <Listing title="Transfers and owner money" rows={day.moves} columns={[
            { head: 'Type', cell: (r) => MOVE_NAMES[r.kind] },
            { head: 'Where', cell: movePath },
            { head: 'Note', cell: (r) => r.note },
            { head: 'Amount', cell: (r) => formatMoney(r.amountPaisa), right: true }
          ]} />
          <Listing title="Returns" rows={day.returns} columns={[
            { head: 'Type', cell: (r) => (r.type === 'sale' ? 'Sale return' : 'Purchase return') },
            { head: 'Name', cell: (r) => r.party },
            { head: 'Amount', cell: (r) => formatMoney(r.total), right: true }
          ]} />
          <Listing title="Stock adjustments" rows={day.adjustments} columns={[
            { head: 'Item', cell: (r) => r.item },
            { head: 'Reason', cell: (r) => REASONS[r.reason] ?? r.reason },
            { head: 'Pieces', cell: (r) => (r.qty > 0 ? `+${r.qty}` : r.qty), right: true },
            { head: 'Value', cell: (r) => formatMoney(r.value), right: true }
          ]} />
        </>
      )}
    </div>
  )
}
