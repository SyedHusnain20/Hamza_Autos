import { useEffect, useState } from 'react'
import type { ProfitAndLoss } from '../../../shared/ledger'
import { formatMoney } from '../../../shared/money'
import { businessDate } from '../../../shared/time'
import { Button, call, useToast } from '../../ui'
import { INPUT } from '../purchases/common'

export function ProfitView() {
  const today = businessDate()
  const month = `${today.slice(0, 7)}-01`
  const [range, setRange] = useState({ from: month, to: today })
  const [result, setResult] = useState<{ key: string; data: ProfitAndLoss }>()
  const toast = useToast()
  const key = `${range.from} ${range.to}`
  const wrong = range.from > range.to
  useEffect(() => {
    if (range.from && range.to && !wrong)
      call('ledger.profitAndLoss', range).then((data) => setResult({ key, data }), (e: Error) => toast(e.message, true))
  }, [key])
  const p = result?.key === key ? result.data : undefined

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label>From <input type="date" className={INPUT} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
        <label>To <input type="date" className={INPUT} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
        <Button plain onClick={() => setRange({ from: today, to: today })}>Today</Button>
        <Button plain onClick={() => setRange({ from: month, to: today })}>This month</Button>
      </div>
      {wrong && <p role="alert">The start date is after the end date.</p>}
      {p && (
        <table className="w-full max-w-md">
          <tbody>
            {([
              ['Sales', p.sales], ['Less sale returns', -p.saleReturns], ['Net sales', p.netSales, true],
              ['Less cost of pieces sold', -p.cogs], ['Gross profit', p.grossProfit, true],
              ['Less stock loss', -p.stockLoss], ['Less expenses', -p.expenses], ['Net profit', p.netProfit, true]
            ] as const).map(([name, value, strong]) => (
              <tr key={name} className={`border-b border-rule ${strong ? 'font-semibold' : ''}`} data-testid={`pl ${name}`}>
                <td className="py-1.5">{name}</td><td className="text-right">{formatMoney(value || 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
