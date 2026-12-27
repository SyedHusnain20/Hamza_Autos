import { useEffect, useState } from 'react'
import { ADJUSTMENT_REASONS } from '../../../shared/items'
import type { Day } from '../../../shared/ledger'
import { formatMoney } from '../../../shared/money'
import { businessDate } from '../../../shared/time'
import { Button, call, useToast } from '../../ui'
import { VoidBox } from '../VoidBox'
import { INPUT } from '../purchases/common'
import { Categories } from './Categories'
import { ExpensePanel } from './ExpensePanel'
import { Listing, METHOD_NAMES, rupees, type Column } from './common'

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
  const [voiding, setVoiding] = useState<Day['expenses'][number]>()
  const [managing, setManaging] = useState(false)
  // Bumped after a save or void, so the chosen day is read again
  const [changes, setChanges] = useState(0)
  const toast = useToast()
  useEffect(() => { call('ledger.day', { date }).then(setDay, (e: Error) => toast(e.message, true)) }, [date, changes])
  const reload = () => setChanges((n) => n + 1)
  // A half-finished void must not follow the user to another day
  const go = (to: string) => { setDate(to); setVoiding(undefined) }

  const t = day?.totals
  const tiles = t ? [
    ['Counter sales', t.counterSales], ['Khata sales', t.khataSales], ['Expenses', t.expenses], ['Purchases', t.purchases],
    ['Money received', t.received], ['Paid to suppliers', t.paidToSuppliers], ['Sale returns', t.saleReturns],
    ['Purchase returns', t.purchaseReturns], ['Stock loss', t.stockLoss], ['Refunds to customers', t.customerRefunds],
    ['Refunds from suppliers', t.supplierRefunds]
  ] as const : []

  if (managing) return <Categories onBack={() => setManaging(false)} />
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button plain onClick={() => go(shift(date, -1))}>Previous day</Button>
        <input type="date" aria-label="Day" className={INPUT} value={date} max={today} onChange={(e) => e.target.value && go(e.target.value)} />
        <Button plain disabled={date >= today} onClick={() => go(shift(date, 1))}>Next day</Button>
        {date !== today && <Button plain onClick={() => go(today)}>Today</Button>}
      </div>
      {/* Nothing is shown until the chosen date has loaded, so figures never sit under the wrong date */}
      {day && day.date === date && (
        <>
          {day.beforeGoLive && <p role="alert" className="bg-amber-100 p-2">This date is before the first day of use.</p>}
          <section aria-label="Profit" className="flex flex-wrap items-end justify-between gap-4 rounded border border-rule bg-white p-5">
            <div data-testid="Profit on sales">
              <p className="font-semibold">Profit on sales</p>
              <p className={`text-4xl font-semibold ${day.totals.grossProfit < 0 ? 'text-cover' : ''}`}>{rupees(day.totals.grossProfit)}</p>
            </div>
            <div data-testid="Profit after expenses" className="text-right">
              <p>Profit after expenses</p>
              <p className={`text-xl font-semibold ${day.totals.netProfit < 0 ? 'text-cover' : ''}`}>{rupees(day.totals.netProfit)}</p>
            </div>
          </section>
          <ul className="grid grid-cols-3 gap-2 lg:grid-cols-4 xl:grid-cols-6">
            {tiles.map(([name, value]) => (
              <li key={name} className="rounded border border-rule bg-white px-3 py-2" data-testid={name}>
                <p className="text-sm">{name}</p><p className="text-lg font-semibold">{formatMoney(value)}</p>
              </li>
            ))}
          </ul>
          {!day.beforeGoLive && <ExpensePanel date={date} onSaved={reload} onManage={() => setManaging(true)} />}
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <div className="min-w-0 space-y-6">
              {voiding && (
                <VoidBox key={voiding.id} action="Void this expense" done="Expense voided" onCancel={() => setVoiding(undefined)}
                  onVoid={async (reason) => {
                    await call('expenses.void', { id: voiding.id, reason })
                    setVoiding(undefined)
                    reload()
                  }}>
                  <p>Void {voiding.docNo}, {rupees(voiding.amount)}, {voiding.category}?</p>
                </VoidBox>
              )}
              <Listing title="Expenses" rows={day.expenses} onVoid={setVoiding} columns={[
                { head: 'Category', cell: (r) => r.category },
                { head: 'Note', cell: (r) => r.note },
                { head: 'Method', cell: (r) => METHOD_NAMES[r.method] },
                { head: 'Amount', cell: (r) => formatMoney(r.amount), right: true }
              ]} />
              <Listing title="Supplier purchases" rows={day.purchases} columns={[
                { head: 'Supplier', cell: (r) => r.supplier },
                { head: 'Item', cell: (r) => r.items },
                { head: 'Qty', cell: (r) => r.qty, right: true },
                { head: 'Total', cell: (r) => formatMoney(r.total), right: true }
              ]} />
            </div>
            <div className="min-w-0 space-y-6">
              <Listing title="Khata sales" rows={day.sales.filter((s) => !s.walkIn)} columns={[
                { head: 'Customer', cell: (r) => r.customer },
                { head: 'Item', cell: (r) => r.items },
                { head: 'Qty', cell: (r) => r.qty, right: true },
                { head: 'Total', cell: (r) => formatMoney(r.total), right: true },
                { head: 'Profit', cell: (r) => formatMoney(r.profit), right: true }
              ]} />
              <Listing title="Counter sales" rows={day.sales.filter((s) => s.walkIn)} columns={[
                { head: 'Total', cell: (r) => formatMoney(r.total), right: true },
                { head: 'Profit', cell: (r) => formatMoney(r.profit), right: true }
              ]} />
            </div>
          </div>
          <Listing title="Money received" rows={day.payments.filter((p) => p.direction === 'in')} columns={paymentColumns} />
          <Listing title="Money paid" rows={day.payments.filter((p) => p.direction === 'out')} columns={paymentColumns} />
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
