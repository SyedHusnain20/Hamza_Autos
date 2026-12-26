import { useEffect, useRef, useState } from 'react'
import { ADJUSTMENT_REASONS, type AdjustmentFilter, type AdjustmentReason, type AdjustmentRow, type ItemRow } from '../../../shared/items'
import { formatMoney } from '../../../shared/money'
import { call, useToast } from '../../ui'
import { INPUT } from '../purchases/common'
import { VoidBox } from '../VoidBox'

export function Adjustments({ onHistory }: { onHistory: (item: Pick<ItemRow, 'id' | 'name' | 'company' | 'code'>) => void }) {
  const [filter, setFilter] = useState<AdjustmentFilter>({ text: '' })
  const [rows, setRows] = useState<AdjustmentRow[]>([])
  const [voiding, setVoiding] = useState<AdjustmentRow>()
  const [version, setVersion] = useState(0)
  const request = useRef(0)
  const toast = useToast()
  useEffect(() => {
    const mine = ++request.current
    call('adjustments.list', filter).then((r) => { if (mine === request.current) setRows(r) }, (e: Error) => toast(e.message, true))
  }, [filter, version])
  const change = (part: Partial<AdjustmentFilter>) => setFilter((f) => ({ ...f, ...part }))

  return (
    <div className="space-y-3">
      <p>To make a correction, choose an item on the Items tab and press Fix stock.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search adjustments" placeholder="Search number, item or note" maxLength={100} className={`${INPUT} w-72`}
          value={filter.text} onChange={(e) => change({ text: e.target.value })} />
        <label>From <input type="date" className={INPUT} value={filter.from ?? ''} onChange={(e) => change({ from: e.target.value || undefined })} /></label>
        <label>To <input type="date" className={INPUT} value={filter.to ?? ''} onChange={(e) => change({ to: e.target.value || undefined })} /></label>
        <select aria-label="Reason filter" className={INPUT} value={filter.reason ?? ''} onChange={(e) => change({ reason: (e.target.value || undefined) as AdjustmentReason | undefined })}>
          <option value="">Reason: all</option>
          {Object.entries(ADJUSTMENT_REASONS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <button type="button" className="underline" onClick={() => setFilter({ text: '' })}>Clear</button>
      </div>
      {voiding && (
        <VoidBox action="Void this adjustment" done="Adjustment voided" onCancel={() => setVoiding(undefined)}
          onVoid={async (reason) => {
            await call('adjustments.void', { id: voiding.id, reason })
            setVoiding(undefined)
            setVersion((v) => v + 1)
          }}>
          <p>Void {voiding.docNo}? {voiding.qty > 0
            ? `${voiding.qty} pieces will be taken out of stock again.` : `${-voiding.qty} pieces will go back into stock.`}</p>
        </VoidBox>
      )}
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule">
          <th className="py-2">Date</th><th>Number</th><th>Item</th><th>Reason</th><th>Note</th><th className="text-right">Pieces</th><th className="text-right">Value</th><th />
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={`border-b border-rule ${r.voided ? 'opacity-60' : ''}`}>
              <td className="py-1.5">{r.date}</td><td>{r.docNo}</td>
              <td><button type="button" className="underline" onClick={() => onHistory({ id: r.itemId, name: r.name, company: r.company, code: r.code })}>
                {r.name} - {r.company} - {r.code}</button></td>
              <td>{ADJUSTMENT_REASONS[r.reason]}</td><td>{r.voided ? `Voided: ${r.voidReason}` : r.note}</td>
              <td className="text-right">{r.qty > 0 ? `+${r.qty}` : r.qty}</td><td className="text-right">{formatMoney(r.valuePaisa)}</td>
              <td className="text-right">{r.voided ? <span className="text-cover">VOID</span>
                : <button type="button" className="underline" aria-label={`Void ${r.docNo}`} onClick={() => setVoiding(r)}>Void</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>No adjustments found.</p>}
      {rows.length === 500 && <p>Showing the newest 500. Narrow the dates to see older ones.</p>}
    </div>
  )
}
