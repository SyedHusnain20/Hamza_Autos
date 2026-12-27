import { useEffect, useState } from 'react'
import { formatMoney, mulDivRound } from '../../../shared/money'
import type { SaleDetail } from '../../../shared/sales'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { INPUT, balanceText } from '../purchases/common'
import { ReturnForm } from '../ReturnForm'
import { ReturnList } from '../ReturnList'

function VoidPanel({ sale, onDone, onCancel }: { sale: SaleDetail; onDone: () => void; onCancel: () => void }) {
  const [reason, setReason] = useState('')
  const [payment, setPayment] = useState<'refund' | 'keep'>()
  const [refundMethod, setRefundMethod] = useState<'cash' | 'bank' | 'wallet'>('cash')
  const { busy, run } = useAction()
  const paid = sale.heldPaisa > 0 && sale.totalPaisa > 0
  const refund = Math.min(sale.heldPaisa, sale.totalPaisa)
  const extra = sale.heldPaisa - refund
  const confirm = () => run(async () => {
    if (!reason.trim()) throw new Error('Write the reason.')
    if (paid && !sale.walkIn && !payment) throw new Error('Choose what happens to the money received.')
    await call('sales.void', { id: sale.id, reason, payment: sale.walkIn ? 'refund' : payment, refundMethod })
    onDone()
  }, 'Sale voided')
  return (
    <div className="max-w-xl space-y-3 rounded border border-cover p-4">
      <p>Voiding puts these pieces back into stock. The bill stays in the list, marked VOID.</p>
      <Field label="Reason" value={reason} maxLength={200} autoFocus onChange={(e) => setReason(e.target.value)} />
      {paid && (
        <fieldset className="space-y-1">
          <legend className="font-semibold">Rs. {formatMoney(sale.heldPaisa)} was received with this bill</legend>
          {sale.walkIn ? <p>Give Rs. {formatMoney(refund)} back to the customer.</p> : <>
            <label className="flex gap-2"><input type="radio" name="money" checked={payment === 'refund'} onChange={() => setPayment('refund')} /> Give back Rs. {formatMoney(refund)}</label>
            <label className="flex gap-2"><input type="radio" name="money" checked={payment === 'keep'} onChange={() => setPayment('keep')} /> Keep it in the customer’s khata</label>
          </>}
          {extra > 0 && <p>The extra Rs. {formatMoney(extra)} paid the old balance and stays there.</p>}
          {(sale.walkIn || payment === 'refund') && (
            <select aria-label="Money given back by" className={INPUT} value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as typeof refundMethod)}>
              <option value="cash">Cash</option><option value="bank">Bank</option><option value="wallet">Wallet</option>
            </select>
          )}
        </fieldset>
      )}
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => void confirm()}>Void this sale</Button>
        <Button plain onClick={onCancel}>Keep it</Button>
      </div>
    </div>
  )
}

/** Profit on the pieces the customer kept. */
const keptProfit = (l: SaleDetail['lines'][number]) =>
  mulDivRound(l.totalPaisa, l.qty - l.returnedQty, l.qty) - (l.costPaisa - l.returnedCostPaisa)

export function SaleView({ id, onBack, onNew, backLabel = 'Back to sales' }: {
  id: number; onBack: () => void; onNew?: () => void; backLabel?: string
}) {
  const [s, setSale] = useState<SaleDetail>()
  const [voiding, setVoiding] = useState(false)
  const [returning, setReturning] = useState(false)
  const toast = useToast()
  const { busy, run } = useAction()
  const load = () => call('sales.get', { id }).then(setSale, (e: Error) => toast(e.message, true))
  useEffect(() => { void load() }, [id])
  if (!s) return null
  const hasReturns = s.returns.some((r) => !r.voided)
  const canReturn = !s.voided && s.lines.some((l) => l.returnedQty < l.qty)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="mr-auto">
          <h2 className="text-lg font-semibold">{s.docNo} {s.voided && <span className="text-cover">VOID</span>}</h2>
          <p>{s.customer} · {s.date}</p>
          {s.note && <p>{s.note}</p>}
          {s.voided && <p>Voided because: {s.voidReason}</p>}
        </div>
        <Button disabled={busy} onClick={() => void run(() => call('bills.print', { id }))}>Print A4</Button>
        <Button plain disabled={busy} onClick={() => void run(async () => { const file = await call('bills.pdf', { id }); if (file) toast(`Saved ${file}`) })}>Save PDF</Button>
        <Button plain disabled={busy} onClick={() => void run(() => call('bills.png', { id }), 'Picture copied. Paste it in WhatsApp with Ctrl+V.')}>Copy as picture</Button>
        {canReturn && !returning && <Button plain onClick={() => { setReturning(true); setVoiding(false) }}>Return items</Button>}
        {!s.voided && !voiding && !hasReturns && <Button plain onClick={() => { setVoiding(true); setReturning(false) }}>Void</Button>}
        {onNew && <Button plain onClick={onNew}>New sale</Button>}
        <Button plain onClick={onBack}>{backLabel}</Button>
      </div>
      {voiding && <VoidPanel sale={s} onCancel={() => setVoiding(false)} onDone={() => { setVoiding(false); void load() }} />}
      {!s.voided && hasReturns && <p>To void this sale, void its returns first.</p>}
      {returning && (
        <ReturnForm type="sale" walkIn={s.walkIn} docId={s.id} docNo={s.docNo} billDate={s.date}
          lines={s.lines.map((l) => ({ ...l, unitPaisa: l.unitPricePaisa }))}
          onCancel={() => setReturning(false)} onDone={() => { setReturning(false); void load() }} />
      )}
      <table className="w-full text-left">
        <thead><tr className="border-b border-rule">
          <th className="py-2">Item</th><th className="text-right">Quantity</th><th className="text-right">Returned</th><th className="text-right">Price</th>
          <th className="text-right">Total</th><th className="text-right">Cost</th><th className="text-right">Profit</th>
        </tr></thead>
        <tbody>
          {s.lines.map((l) => (
            <tr key={l.id} className={`border-b border-rule ${l.totalPaisa < l.costPaisa ? 'bg-red-100' : ''}`}>
              <td className="py-1.5">{l.label}</td><td className="text-right">{l.qty}</td><td className="text-right">{l.returnedQty || '-'}</td>
              <td className="text-right">{formatMoney(l.unitPricePaisa)}</td><td className="text-right">{formatMoney(l.totalPaisa)}</td>
              <td className="text-right">{formatMoney(l.costPaisa)}</td><td className="text-right">{formatMoney(keptProfit(l))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ReturnList rows={s.returns} extra={(r) => (r.refundPaisa ? `, cash back Rs. ${formatMoney(r.refundPaisa)}` : '')}
        effect={(r) => `The pieces leave stock again${r.refundPaisa ? ' and the cash refund is voided too' : ''}.`}
        onVoid={async (returnId, reason) => { await call('saleReturns.void', { id: returnId, reason }); await load() }} />
      <div className="text-right">
        <p>Discount: Rs. {formatMoney(s.discountPaisa)}</p>
        <p className="font-semibold">Total: Rs. {formatMoney(s.totalPaisa)}</p>
        <p>Received on the bill: Rs. {formatMoney(s.receivedPaisa)}</p>
        {!s.walkIn && <p>Before this bill: {balanceText(s.previousPaisa, 'customer')}</p>}
        <p data-testid="sale-profit">Profit: Rs. {formatMoney(s.profitPaisa)} <span className="text-sm">(never printed)</span></p>
      </div>
    </div>
  )
}
