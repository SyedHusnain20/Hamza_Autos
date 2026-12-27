import { useEffect, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import type { PurchaseDetail } from '../../../shared/purchases'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { INPUT } from './common'
import { ReturnForm } from '../ReturnForm'
import { ReturnList } from '../ReturnList'

function VoidPanel({ purchase, onDone, onCancel }: { purchase: PurchaseDetail; onDone: () => void; onCancel: () => void }) {
  const [reason, setReason] = useState('')
  const [payment, setPayment] = useState<'refund' | 'keep'>()
  const [refundMethod, setRefundMethod] = useState<'cash' | 'bank' | 'wallet'>('cash')
  const { busy, run } = useAction()
  // Only up to the purchase total can come back; anything above it paid older dues
  const back = Math.min(purchase.paidPaisa, purchase.totalPaisa)
  const extra = purchase.paidPaisa - back
  const paid = back > 0
  const confirm = () => run(async () => {
    if (!reason.trim()) throw new Error('Write the reason.')
    if (paid && !payment) throw new Error('Choose what happens to the money paid.')
    await call('purchases.void', { id: purchase.id, reason, payment, refundMethod })
    onDone()
  }, 'Purchase voided')
  return (
    <div className="max-w-xl space-y-3 rounded border border-cover p-4">
      <p>Voiding removes these pieces from stock. The entry stays in the list, marked VOID.</p>
      <Field label="Reason" value={reason} maxLength={200} autoFocus onChange={(e) => setReason(e.target.value)} />
      {paid && (
        <fieldset className="space-y-1">
          <legend className="font-semibold">Rs. {formatMoney(purchase.paidPaisa)} was paid with this purchase</legend>
          <label className="flex gap-2"><input type="radio" name="money" checked={payment === 'refund'} onChange={() => setPayment('refund')} /> The supplier gave Rs. {formatMoney(back)} back</label>
          <label className="flex gap-2"><input type="radio" name="money" checked={payment === 'keep'} onChange={() => setPayment('keep')} /> The supplier keeps it (it lowers what we owe, or stays as advance)</label>
          {payment === 'refund' && (
            <select aria-label="Money received by" className={INPUT} value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as typeof refundMethod)}>
              <option value="cash">Cash</option><option value="bank">Bank</option><option value="wallet">Wallet</option>
            </select>
          )}
        </fieldset>
      )}
      {extra > 0 && <p>Rs. {formatMoney(extra)} was paid above this purchase. That part stays paid.</p>}
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => void confirm()}>Void this purchase</Button>
        <Button plain onClick={onCancel}>Keep it</Button>
      </div>
    </div>
  )
}

export function PurchaseView({ id, onBack, backLabel = 'Back to purchases' }: { id: number; onBack: () => void; backLabel?: string }) {
  const [p, setPurchase] = useState<PurchaseDetail>()
  const [voiding, setVoiding] = useState(false)
  const [returning, setReturning] = useState(false)
  const toast = useToast()
  const load = () => call('purchases.get', { id }).then(setPurchase, (e: Error) => toast(e.message, true))
  useEffect(() => { void load() }, [id])
  if (!p) return null
  const hasReturns = p.returns.some((r) => !r.voided)
  const canReturn = !p.voided && p.lines.some((l) => l.returnedQty < l.qty)
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <div className="mr-auto">
          <h2 className="text-lg font-semibold">{p.docNo} {p.voided && <span className="text-cover">VOID</span>}</h2>
          <p>{p.supplier} · {p.date}{p.invoiceNo && ` · their bill ${p.invoiceNo}`}</p>
          {p.note && <p>{p.note}</p>}
          {p.voided && <p>Voided because: {p.voidReason}</p>}
        </div>
        {canReturn && !returning && <Button plain onClick={() => { setReturning(true); setVoiding(false) }}>Return items</Button>}
        {!p.voided && !voiding && !hasReturns && <Button plain onClick={() => { setVoiding(true); setReturning(false) }}>Void</Button>}
        <Button plain onClick={onBack}>{backLabel}</Button>
      </div>
      {voiding && <VoidPanel purchase={p} onCancel={() => setVoiding(false)} onDone={() => { setVoiding(false); void load() }} />}
      {!p.voided && hasReturns && <p>To void this purchase, void its returns first.</p>}
      {returning && (
        <ReturnForm type="purchase" docId={p.id} docNo={p.docNo} billDate={p.date}
          lines={p.lines.map((l) => ({ ...l, unitPaisa: l.unitCostPaisa }))}
          onCancel={() => setReturning(false)} onDone={() => { setReturning(false); void load() }} />
      )}
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule">
          <th className="py-2">Item</th><th className="text-right">Quantity</th><th className="text-right">Returned</th><th className="text-right">Cost per piece</th><th className="text-right">Total</th>
        </tr></thead>
        <tbody>
          {p.lines.map((l) => (
            <tr key={l.id} className="border-b border-rule">
              <td className="py-1.5">{l.label}</td><td className="text-right">{l.qty}</td><td className="text-right">{l.returnedQty || '-'}</td>
              <td className="text-right">{formatMoney(l.unitCostPaisa)}</td><td className="text-right">{formatMoney(l.totalPaisa)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ReturnList rows={p.returns} effect={() => 'The pieces come back into stock.'}
        onVoid={async (returnId, reason) => { await call('purchaseReturns.void', { id: returnId, reason }); await load() }} />
      <p className="text-right font-semibold">Total: Rs. {formatMoney(p.totalPaisa)}</p>
      <p className="text-right">Paid against this purchase: Rs. {formatMoney(p.paidPaisa)}</p>
    </div>
  )
}
