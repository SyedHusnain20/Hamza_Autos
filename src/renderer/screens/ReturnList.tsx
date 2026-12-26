import { useState } from 'react'
import type { ReturnRow } from '../../shared/sales'
import { rupees } from './ledger/common'
import { VoidBox } from './VoidBox'

/** The returns made against one bill or purchase, voided ones included. */
export function ReturnList<T extends ReturnRow>({ rows, effect, extra, onVoid }: {
  rows: T[]; effect: (row: T) => string; extra?: (row: T) => string; onVoid: (id: number, reason: string) => Promise<unknown>
}) {
  const [voiding, setVoiding] = useState<T>()
  if (!rows.length) return null
  return (
    <section aria-label="Returns" className="space-y-2">
      <h3 className="text-lg font-semibold">Returns</h3>
      {voiding && (
        <VoidBox action="Void this return" done="Return voided" onCancel={() => setVoiding(undefined)}
          onVoid={async (reason) => { await onVoid(voiding.id, reason); setVoiding(undefined) }}>
          <p>Void {voiding.docNo}? {effect(voiding)}</p>
        </VoidBox>
      )}
      <ul>
        {rows.map((r) => (
          <li key={r.id} className={`flex flex-wrap gap-4 border-b border-rule py-1.5 ${r.voided ? 'opacity-60' : ''}`}>
            <span>{r.docNo}</span><span>{r.date}</span><span className="grow">{r.items}</span>
            <span>{rupees(r.totalPaisa)}{extra?.(r)}</span>
            {r.voided ? <span className="text-cover">VOID: {r.voidReason}</span>
              : <button type="button" className="underline" aria-label={`Void ${r.docNo}`} onClick={() => setVoiding(r)}>Void</button>}
          </li>
        ))}
      </ul>
    </section>
  )
}
