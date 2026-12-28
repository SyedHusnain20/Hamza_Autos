import { useEffect, useRef, useState } from 'react'
import type { BillDetail, KhataEntry } from '../../../shared/khata'
import { formatMoney } from '../../../shared/money'
import type { PartyType } from '../../../shared/parties'
import { Button, call, useAction, useToast } from '../../ui'
import { METHOD_NAMES, rupees } from '../ledger/common'
import { ReturnForm } from '../ReturnForm'
import { due } from './due'

/** One khata bill: print it, restore it, or return goods from it. */
export function BillView({ type, id, onBack, backLabel }: { type: PartyType; id: number; onBack: () => void; backLabel: string }) {
  const [bill, setBill] = useState<BillDetail>()
  const [returning, setReturning] = useState<KhataEntry>()
  const [restoring, setRestoring] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const toast = useToast()
  const { busy, run } = useAction()
  const ref = { type, id }
  const load = () => call('partyBills.get', ref).then(setBill, (e: Error) => toast(e.message, true))
  useEffect(() => { void load() }, [type, id])
  // Opened from the bottom of a long profile, so start at the top of the bill
  useEffect(() => { top.current?.scrollIntoView() }, [bill === undefined])
  if (!bill) return null
  const customer = type === 'customer'
  const name = `${customer ? 'Bill' : 'Purchase bill'} ${bill.docNo}`

  const total = (label: string, value: string, strong?: boolean) => (
    <tr className={strong ? 'border-t border-rule font-semibold' : ''}><td className="py-0.5 pr-8">{label}</td><td className="text-right">{value}</td></tr>
  )
  const money = (paisa: number) => `Rs. ${due(paisa)}`

  return (
    <div ref={top} className="space-y-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="mr-auto">
          <h2 className="text-lg font-semibold">{name}</h2>
          <p>{[bill.name, bill.phone, bill.date].filter(Boolean).join(' · ')}</p>
        </div>
        <Button disabled={busy} onClick={() => void run(() => call('partyBills.print', ref))}>Print A4</Button>
        <Button plain disabled={busy} onClick={() => void run(async () => { const file = await call('partyBills.pdf', ref); if (file) toast(`Saved ${file}`) })}>Save PDF</Button>
        <Button plain disabled={busy} onClick={() => void run(() => call('partyBills.png', ref), 'Picture copied. Paste it in WhatsApp with Ctrl+V.')}>Copy as picture</Button>
        <Button plain onClick={() => { setRestoring(true); setReturning(undefined) }}>Restore bill</Button>
        <Button plain onClick={onBack}>{backLabel}</Button>
      </div>

      {restoring && (
        <div role="alert" className="space-y-2 rounded border border-cover bg-amber-100 p-3">
          <p className="font-semibold">Restore {bill.docNo}?</p>
          <p>Its {customer ? 'sales' : 'purchases'}, returns and payments go back to unbilled with the same dates and amounts.
            The bill is removed, and any printed or WhatsApp copy no longer matches.</p>
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => void run(async () => { await call('partyBills.restore', ref); onBack() }, `Bill ${bill.docNo} restored`)}>Yes, restore</Button>
            <Button plain onClick={() => setRestoring(false)}>No</Button>
          </div>
        </div>
      )}

      {returning && (
        <ReturnForm key={returning.id} {...(customer ? { type: 'sale' as const, walkIn: false } : { type: 'purchase' as const })}
          docId={returning.id} docNo={returning.docNo} billDate={returning.date}
          lines={[{ id: returning.lineId, label: returning.label, qty: returning.qty, returnedQty: returning.returnedQty, unitPaisa: returning.pricePaisa }]}
          onCancel={() => setReturning(undefined)} onDone={() => { setReturning(undefined); void load() }} />
      )}

      <section aria-label="Items" className="space-y-2">
        <h3 className="font-semibold">Items</h3>
        {bill.entries.length === 0 ? <p>No items on this bill.</p> : <>
          <table className="w-full text-left">
            <thead><tr className="border-b border-rule">
              <th className="py-2">Date</th><th>Item</th><th className="text-right">Qty</th><th className="text-right">Rate</th><th className="text-right">Amount</th><th />
            </tr></thead>
            <tbody>
              {bill.entries.map((e) => (
                <tr key={e.id} className="border-b border-rule">
                  <td className="py-1.5 whitespace-nowrap">{e.date}</td>
                  <td>{e.label}{e.returnedQty > 0 && <span className="block text-sm">{e.returnedQty} returned</span>}</td>
                  <td className="text-right">{e.qty}</td><td className="text-right">{formatMoney(e.pricePaisa)}</td>
                  <td className="text-right">{formatMoney(e.totalPaisa)}</td>
                  <td className="pl-3 text-right">
                    {e.returnedQty < e.qty && <button type="button" className="underline" aria-label={`Return ${e.docNo}`}
                      onClick={() => { setReturning(e); setRestoring(false) }}>Return</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm">A return made here goes on the next bill. This bill does not change.</p>
        </>}
      </section>

      {bill.returns.length > 0 && (
        <section aria-label="Returned goods" className="space-y-2">
          <h3 className="font-semibold">Returned goods</h3>
          <table className="w-full text-left">
            <thead><tr className="border-b border-rule">
              <th className="py-2">Date</th><th>Item</th><th className="text-right">Qty</th><th className="text-right">Amount</th>
            </tr></thead>
            <tbody>
              {bill.returns.map((r) => (
                <tr key={r.id} className="border-b border-rule">
                  <td className="py-1.5">{r.date}</td>
                  <td>{r.items}{r.cashBackPaisa > 0 && <span className="block text-sm">Cash given back: {rupees(r.cashBackPaisa)}</span>}</td>
                  <td className="text-right">{r.qty}</td><td className="text-right">{formatMoney(r.valuePaisa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <table data-testid="bill-totals" className="ml-auto">
        <tbody>
          {total('This bill', money(bill.subtotalPaisa))}
          {total('Previous balance', money(bill.previousPaisa))}
          {total('Grand total', money(bill.totalPaisa), true)}
          {total('Returns', money(bill.returnsPaisa))}
          {total('Total paid', bill.paidPaisa ? money(bill.paidPaisa) : 'not paid yet')}
          {bill.advanceBackPaisa > 0 && total(customer ? 'Advance given back' : 'Advance received back', money(bill.advanceBackPaisa))}
          {total('Remaining', money(bill.remainingPaisa), true)}
        </tbody>
      </table>

      {bill.payments.length > 0 && (
        <section aria-label="Payments" className="space-y-2">
          <h3 className="font-semibold">Payments</h3>
          <table className="w-full text-left">
            <thead><tr className="border-b border-rule"><th className="py-2">Date</th><th>Method</th><th className="text-right">Amount</th></tr></thead>
            <tbody>
              {bill.payments.map((p) => (
                <tr key={p.id} className="border-b border-rule">
                  <td className="py-1.5">{p.date}</td>
                  <td>{METHOD_NAMES[p.method]}{p.advanceBack && (customer ? ' (advance given back)' : ' (advance received back)')}</td>
                  <td className="text-right">{formatMoney(p.amountPaisa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
