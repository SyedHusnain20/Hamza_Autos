import { useEffect, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import { REPORTS, type Report, type ReportKind } from '../../../shared/reports'
import { businessDate } from '../../../shared/time'
import { Button, call, useToast } from '../../ui'
import { INPUT, PANEL } from '../purchases/common'

export function ReportsScreen() {
  const today = businessDate(Date.now())
  const [kind, setKind] = useState<ReportKind>('sales')
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`)
  const [to, setTo] = useState(today)
  const [report, setReport] = useState<Report>()
  const toast = useToast()
  const fail = (e: Error) => toast(e.message, true)
  useEffect(() => {
    let current = true
    setReport(undefined)
    if (from && to) call('reports.get', { kind, from, to }).then((r) => { if (current) setReport(r) }, fail)
    return () => { current = false }
  }, [kind, from, to])

  const total = report?.columns.map((_, i) => report.total.includes(i)
    ? report.rows.reduce((t, row) => t + Number(row[i]), 0) : i ? '' : 'Total')
  const show = (c: string | number, i: number) => typeof c === 'number' && report!.money.includes(i) ? formatMoney(c) : c
  // CSV opens in Excel. Text that looks like a formula is quoted so Excel does not run it
  const save = () => {
    const cell = (c: string | number, i: number) => typeof c === 'number' ? String(report!.money.includes(i) ? c / 100 : c)
      : `"${(/^[=+\-@]/.test(c) ? `'${c}` : c).replace(/"/g, '""')}"`
    const text = [report!.columns, ...report!.rows].map((row) => row.map(cell).join(',')).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([`\ufeff${text}`], { type: 'text/csv' }))
    a.download = `${kind}-${from}-to-${to}.csv`
    a.click()
  }
  const line = (row: (string | number)[], key: number, bold = false) => (
    <tr key={key} className={`border-b border-rule ${bold ? 'font-semibold' : ''}`}>
      {row.map((c, i) => <td key={i} className={`py-1 ${typeof c === 'number' ? 'text-right' : ''}`}>{show(c, i)}</td>)}
    </tr>
  )
  return (
    <div className="max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Report" className={INPUT} value={kind} onChange={(e) => setKind(e.target.value as ReportKind)}>
          {Object.entries(REPORTS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
        <input type="date" aria-label="From" className={INPUT} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" aria-label="To" className={INPUT} value={to} onChange={(e) => setTo(e.target.value)} />
        <Button disabled={!report} onClick={() => call('reports.print', { kind, from, to }).catch(fail)}>Print A4</Button>
        <Button disabled={!report} onClick={save}>Export to Excel</Button>
      </div>
      {report && (
        <div className={`${PANEL} overflow-x-auto`}>
          <table aria-label={REPORTS[kind]} className="w-full text-left">
            <thead><tr className="border-b border-rule">
              {report.columns.map((c, i) => <th key={c} className={report.money.includes(i) || report.total.includes(i) ? 'text-right' : ''}>{c}</th>)}
            </tr></thead>
            <tbody>
              {report.rows.map((row, i) => line(row, i))}
              {report.total.length > 0 && report.rows.length > 0 && line(total!, -1, true)}
            </tbody>
          </table>
          {report.rows.length === 0 && <p>Nothing to show.</p>}
        </div>
      )}
    </div>
  )
}
