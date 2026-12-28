import { useState } from 'react'
import { formatMoney } from '../../../shared/money'
import type { KhataReturn } from '../../../shared/khata'
import type { PartyType } from '../../../shared/parties'
import { call } from '../../ui'
import { rupees } from '../ledger/common'
import { VoidBox } from '../VoidBox'
import { PANEL } from '../purchases/common'

export function UnbilledReturns({ type, returns, ticked, follows, onTick, onChanged }: {
  type: PartyType; returns: KhataReturn[]; ticked: (r: KhataReturn) => boolean
  /** Its entry is unbilled too, so the entry's tick decides. */
  follows: (r: KhataReturn) => boolean
  onTick: (r: KhataReturn) => void; onChanged: () => void
}) {
  const [voiding, setVoiding] = useState<KhataReturn>()
  if (!returns.length) return null
  return (
    <section aria-label="Returns (unbilled)" className={`${PANEL} space-y-2`}>
      <h2 className="text-lg font-semibold">Returns (unbilled)</h2>
      {voiding && (
        <VoidBox key={voiding.id} action="Void this return" done="Return voided" onCancel={() => setVoiding(undefined)}
          onVoid={async (reason) => {
            await call(type === 'customer' ? 'saleReturns.void' : 'purchaseReturns.void', { id: voiding.id, reason })
            setVoiding(undefined)
            onChanged()
          }}>
          <p>Void {voiding.docNo}, {voiding.items}, {rupees(voiding.valuePaisa)}?{voiding.cashBackPaisa > 0 && ' The cash given back is voided too.'}</p>
        </VoidBox>
      )}
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule">
          <th className="w-8" /><th className="py-2">Date</th><th>Item</th><th>Qty</th><th className="text-right">Value</th><th className="text-right">Cash back</th><th />
        </tr></thead>
        <tbody>
          {returns.map((r) => (
            <tr key={r.id} className="border-b border-rule">
              <td><input type="checkbox" aria-label={`Select ${r.docNo}`} checked={ticked(r)} disabled={follows(r)}
                title={follows(r) ? 'Goes with its entry above' : undefined} onChange={() => onTick(r)} /></td>
              <td className="py-1.5 whitespace-nowrap">{r.date}</td><td>{r.items}</td><td>{r.qty}</td>
              <td className="text-right">{formatMoney(r.valuePaisa)}</td>
              <td className="text-right">{r.cashBackPaisa ? formatMoney(r.cashBackPaisa) : '-'}</td>
              <td className="text-right"><button type="button" className="underline" aria-label={`Void ${r.docNo}`} onClick={() => setVoiding(r)}>Void</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
