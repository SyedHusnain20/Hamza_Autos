import { useEffect, useRef, useState } from 'react'
import type { BillPreview, KhataEntry, KhataReturn, Unbilled as Rows } from '../../../shared/khata'
import type { PartyType } from '../../../shared/parties'
import { Button, call, useAction, useToast } from '../../ui'
import { rupees } from '../ledger/common'
import { ReturnForm } from '../ReturnForm'
import { UnbilledEntries } from './UnbilledEntries'
import { UnbilledPayments } from './UnbilledPayments'
import { UnbilledReturns } from './UnbilledReturns'

/** The unbilled lists, their ticks, and the bill they would make. */
export function Unbilled({ type, partyId, rows, onChanged, onBill }: {
  type: PartyType; partyId: number; rows: Rows; onChanged: () => void; onBill: (id: number) => void
}) {
  // Everything is ticked again after every reload, so only the unticked rows are remembered
  const [off, setOff] = useState<{ of: Rows; keys: Set<string> }>({ of: rows, keys: new Set() })
  const [preview, setPreview] = useState<BillPreview>()
  const [message, setMessage] = useState('')
  const [returning, setReturning] = useState<KhataEntry>()
  const [askTwins, setAskTwins] = useState(false)
  const request = useRef(0)
  const toast = useToast()
  const { busy, run } = useAction()

  const keys = off.of === rows ? off.keys : new Set<string>()
  const on = (key: string) => !keys.has(key)
  const tick = (changed: string[], value: boolean) => {
    const next = new Set(keys)
    for (const k of changed) { if (value) next.delete(k); else next.add(k) }
    setOff({ of: rows, keys: next })
  }
  const entryIds = new Set(rows.entries.map((e) => e.id))
  const follows = (r: KhataReturn) => entryIds.has(r.entryId)
  const returnOn = (r: KhataReturn) => on(follows(r) ? `e${r.entryId}` : `r${r.id}`)
  const selection = {
    type, partyId,
    entryIds: rows.entries.filter((e) => on(`e${e.id}`)).map((e) => e.id),
    returnIds: rows.returns.filter(returnOn).map((r) => r.id),
    paymentIds: rows.payments.filter((p) => on(`p${p.id}`)).map((p) => p.id)
  }

  useEffect(() => {
    const mine = ++request.current
    setAskTwins(false)
    setPreview(undefined)
    setMessage('')
    call('partyBills.preview', selection).then(
      (r) => { if (mine === request.current) setPreview(r) },
      (e: Error) => { if (mine === request.current) setMessage(e.message) })
  }, [rows, off])

  const generate = (allowDuplicate: boolean) => void run(async () => {
    if (preview?.hasDuplicates && !allowDuplicate) return setAskTwins(true)
    const { id } = await call('partyBills.generate', { ...selection, allowDuplicate })
    const bill = await call('partyBills.get', { type, id })
    toast(`Bill ${bill.docNo} created`)
    onChanged()
    onBill(id)
  })
  const changed = () => { setReturning(undefined); onChanged() }
  const line = (label: string, paisa: number, strong?: boolean) => (
    <tr className={strong ? 'font-semibold' : ''}><td className="py-0.5 pr-8">{label}</td><td className="text-right">{rupees(paisa)}</td></tr>
  )
  const plural = (n: number, one: string) => `${n} selected ${n === 1 ? one : one === 'entry' ? 'entries' : `${one}s`}`

  return (
    <>
      {returning && (
        <ReturnForm key={returning.id} {...(type === 'customer' ? { type: 'sale' as const, walkIn: false } : { type: 'purchase' as const })}
          docId={returning.id} docNo={returning.docNo} billDate={returning.date}
          lines={[{ id: returning.lineId, label: returning.label, qty: returning.qty, returnedQty: returning.returnedQty, unitPaisa: returning.pricePaisa }]}
          onCancel={() => setReturning(undefined)} onDone={changed} />
      )}
      <UnbilledEntries type={type} entries={rows.entries} ticked={(id) => on(`e${id}`)}
        onTick={(ids, value) => tick(ids.map((id) => `e${id}`), value)} onReturn={setReturning} onChanged={changed} />
      <UnbilledReturns type={type} returns={rows.returns} ticked={returnOn} follows={follows}
        onTick={(r) => tick([`r${r.id}`], !returnOn(r))} onChanged={changed} />
      <UnbilledPayments type={type} payments={rows.payments} balance={rows.balancePaisa}
        ticked={(id) => on(`p${id}`)} onTick={(id) => tick([`p${id}`], !on(`p${id}`))} onChanged={changed} />
      <section aria-label="Generate bill" className="space-y-3 rounded border border-rule bg-white p-4">
        <h2 className="text-lg font-semibold">Generate bill</h2>
        {message && <p>{message}</p>}
        {preview && (
          <table data-testid="bill-preview">
            <tbody>
              {line(`${plural(preview.selectedEntries, 'entry')} (of ${preview.unbilledEntries} unbilled)`, preview.subtotalPaisa)}
              {line('Previous due', preview.previousPaisa)}
              {line('Grand total', preview.totalPaisa, true)}
              {preview.selectedReturns > 0 && line('Returns', preview.returnsPaisa)}
              {preview.selectedPayments > 0 && line(plural(preview.selectedPayments, 'payment'), preview.paidPaisa)}
              {preview.advanceBackPaisa > 0 && line(type === 'customer' ? 'Advance given back' : 'Advance received back', preview.advanceBackPaisa)}
              {preview.selectedReturns + preview.selectedPayments > 0 && line('Remaining due', preview.remainingPaisa, true)}
            </tbody>
          </table>
        )}
        {preview && preview.remainingPaisa < 0 && <p className="text-sm">A minus amount is an advance.</p>}
        {askTwins ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 bg-amber-100 p-2">
            <span>Some ticked entries are identical. Generate anyway?</span>
            <Button disabled={busy} onClick={() => generate(true)}>Generate anyway</Button>
            <Button plain onClick={() => setAskTwins(false)}>No</Button>
          </div>
        ) : <Button disabled={busy || !preview} onClick={() => generate(false)}>Generate bill</Button>}
      </section>
    </>
  )
}
