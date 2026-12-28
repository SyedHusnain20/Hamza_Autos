import { useState } from 'react'
import { formatMoney } from '../../../shared/money'
import type { PartyPayment, PartyType } from '../../../shared/parties'
import { call } from '../../ui'
import { METHOD_NAMES, rupees } from '../ledger/common'
import { VoidBox } from '../VoidBox'
import { PANEL } from '../purchases/common'

/** What the payment was, in words: money the other way round must not look like an ordinary payment. */
function kind(type: PartyType, p: PartyPayment) {
  const usual = p.direction === (type === 'customer' ? 'in' : 'out')
  if (usual) return type === 'customer' ? 'Payment received' : 'Payment made'
  if (p.ofReturn || p.source) return type === 'customer' ? 'Refund paid' : 'Refund received'
  return type === 'customer' ? 'Advance given back' : 'Advance received back'
}

export function PaymentHistory({ type, payments, onDeleted }: { type: PartyType; payments: PartyPayment[]; onDeleted: () => void }) {
  const [deleting, setDeleting] = useState<PartyPayment>()
  return (
    <section aria-label="Payment history" className={`${PANEL} space-y-2`}>
      <h2 className="text-lg font-semibold">Payment history</h2>
      {deleting && (
        <VoidBox key={deleting.id} action="Delete this payment" done="Payment deleted" onCancel={() => setDeleting(undefined)}
          onVoid={async (reason) => {
            await call('payments.void', { id: deleting.id, reason })
            setDeleting(undefined)
            onDeleted()
          }}>
          <p>Delete {deleting.docNo}, {rupees(deleting.amountPaisa)}, {deleting.date}?</p>
          {type === 'customer' && deleting.direction === 'in' && deleting.source && (
            <p className="bg-amber-100 p-2">This money was received on bill {deleting.source}. A reprinted bill will still show it as Paid.</p>
          )}
        </VoidBox>
      )}
      {payments.length === 0 ? <p>None.</p> : (
        <table className="w-full text-left">
          <thead><tr className="border-b border-rule">
            <th className="py-2">Date</th><th>Type</th><th>Method</th><th className="text-right">Amount</th><th className="pl-6">Source</th><th />
          </tr></thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="border-b border-rule">
                <td className="py-1.5">{p.date}</td>
                <td>{kind(type, p)}{p.note && <span className="block text-sm">{p.note}</span>}</td>
                <td>{METHOD_NAMES[p.method]}</td>
                <td className="text-right">{formatMoney(p.amountPaisa)}</td>
                <td className="pl-6">{p.billNo || (p.unbilled ? 'Unbilled' : `Earlier${p.source ? ` · ${p.source}` : ''}`)}</td>
                {/* Unbilled ones are changed in the list above, billed ones are locked, a return's refund goes with the return */}
                <td className="text-right">{!p.ofReturn && !p.unbilled && !p.billNo && (
                  <button type="button" className="underline" aria-label={`Delete ${p.docNo}`} onClick={() => setDeleting(p)}>Delete</button>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
