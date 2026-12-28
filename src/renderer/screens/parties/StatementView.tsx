import { useEffect, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import { ENTRY, type PartyDetail, type PartyType } from '../../../shared/parties'
import type { Statement } from '../../../shared/purchases'
import { Button, call, useAction, useToast } from '../../ui'
import { INPUT, PANEL, balanceText } from '../purchases/common'

export function StatementView({ type, party, onBack }: { type: PartyType; party: PartyDetail; onBack: () => void }) {
  const [statement, setStatement] = useState<Statement>()
  const [range, setRange] = useState({ from: '', to: '' })
  const toast = useToast()
  const { busy, run } = useAction()
  const dates = { ...(range.from && { from: range.from }), ...(range.to && { to: range.to }) }
  const doc = { type, id: party.id, ...dates }
  useEffect(() => { call(`${type}s.statement`, { id: party.id, ...dates }).then(setStatement, (e: Error) => toast(e.message, true)) }, [range])
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Statement: {party.name} <span className="font-normal">({balanceText(party.balancePaisa, type)})</span></h2>
        <Button plain onClick={onBack}>Back to profile</Button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {(['from', 'to'] as const).map((k) => <label key={k}>{k === 'from' ? 'From' : 'To'} <input type="date" className={INPUT} value={range[k]}
          onChange={(e) => setRange({ ...range, [k]: e.target.value })} /></label>)}
        <Button disabled={busy} onClick={() => void run(() => call('statements.print', doc))}>Print statement</Button>
        <Button plain disabled={busy} onClick={() => void run(async () => { const file = await call('statements.pdf', doc); if (file) toast(`Saved ${file}`) })}>Save PDF</Button>
        <Button plain disabled={busy} onClick={() => void run(() => call('statements.png', doc), 'Picture copied. Paste it in WhatsApp with Ctrl+V.')}>Copy as picture</Button>
      </div>
      {statement && (
        <div className={PANEL}>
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
      )}
    </div>
  )
}
