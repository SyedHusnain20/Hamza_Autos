import { useEffect, useState } from 'react'
import { formatMoney } from '../../../shared/money'
import type { BillRow, EarlierRecord, Unbilled as Rows } from '../../../shared/khata'
import type { PartyDetail, PartyPayment, PartyType } from '../../../shared/parties'
import { Button, call, useToast } from '../../ui'
import { BillView } from '../bills/BillView'
import { PurchaseView } from '../purchases/PurchaseView'
import { SaleView } from '../sales/SaleView'
import { EntryPanel } from './EntryPanel'
import { BillHistory, EarlierRecords } from './Histories'
import { PartyForm } from './PartyForm'
import { PaymentHistory } from './PaymentHistory'
import { PaymentPanel } from './PaymentPanel'
import { StatementView } from './StatementView'
import { Unbilled } from './Unbilled'

function BalanceCard({ type, party }: { type: PartyType; party: PartyDetail }) {
  const b = party.balancePaisa
  const [label, tone] = b > 0 ? [type === 'customer' ? 'Owes you' : 'You owe', 'bg-cover/10 text-cover-deep']
    : b < 0 ? ['Advance', 'bg-action/10 text-action'] : ['Settled up', 'bg-rule/50']
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded border border-rule bg-white p-4">
      <div>
        <h2 className="text-3xl font-semibold">{party.name}</h2>
        <p>{[party.phone, party.address].filter(Boolean).join(', ')}</p>
      </div>
      <div data-testid="balance" className={`rounded px-6 py-2 text-right ${tone}`}>
        <p>{label}</p>
        <p className="text-3xl font-semibold">Rs. {formatMoney(Math.abs(b))}</p>
      </div>
    </div>
  )
}

interface Data { party: PartyDetail; unbilled: Rows; payments: PartyPayment[]; bills: BillRow[]; earlier: EarlierRecord[] }
type View = { name: 'edit' } | { name: 'statement' } | { name: 'record'; id: number } | { name: 'bill'; id: number }

/** A customer and a supplier work the same way, mirrored. */
export function Profile({ type, id, onBack }: { type: PartyType; id: number; onBack: () => void }) {
  const [data, setData] = useState<Data>()
  const [view, setView] = useState<View>()
  // Bumped after any change, so the balance and lists are read again
  const [changes, setChanges] = useState(0)
  const toast = useToast()
  const reload = () => setChanges((n) => n + 1)
  useEffect(() => {
    const ref = { type, partyId: id }
    Promise.all([call(`${type}s.get`, { id }), call('khata.unbilled', ref), call('payments.ofParty', { type, id }),
      call('partyBills.list', ref), call('khata.earlier', ref)])
      .then(([party, unbilled, payments, bills, earlier]) => setData({ party, unbilled, payments, bills, earlier }),
        (e: Error) => toast(e.message, true))
  }, [id, changes])
  if (!data) return null
  const { party } = data
  const close = () => { setView(undefined); reload() }
  const openBill = (bill: number) => setView({ name: 'bill', id: bill })

  return (
    <>
      {view?.name === 'edit' && <PartyForm type={type} party={party} onCancel={close} onSaved={close} />}
      {view?.name === 'statement' && <StatementView type={type} party={party} onBack={close} />}
      {view?.name === 'bill' && <BillView key={view.id} type={type} id={view.id} onBack={close} backLabel="Back to profile" />}
      {view?.name === 'record' && (type === 'customer' ? <SaleView id={view.id} onBack={close} backLabel="Back to profile" />
        : <PurchaseView id={view.id} onBack={close} backLabel="Back to profile" />)}
      {/* Hidden, not removed, so the date and any half-filled entry stay */}
      <div className={view ? 'hidden' : 'space-y-4'}>
        <div className="flex flex-wrap items-center gap-2">
          <Button plain onClick={onBack}>Back to {type}s</Button>
          <span className="mr-auto" />
          <Button plain onClick={() => setView({ name: 'edit' })}>Edit</Button>
          <Button plain onClick={() => setView({ name: 'statement' })}>Statement</Button>
        </div>
        <BalanceCard type={type} party={party} />
        <div className="grid items-start gap-4 min-[1100px]:grid-cols-2">
          <EntryPanel type={type} partyId={id} version={changes} onSaved={reload} />
          <PaymentPanel type={type} party={party} onSaved={reload} />
        </div>
        <Unbilled type={type} partyId={id} rows={data.unbilled} onChanged={reload} onBill={openBill} />
        <BillHistory bills={data.bills} onOpen={openBill} />
        <PaymentHistory type={type} payments={data.payments} onDeleted={reload} />
        <EarlierRecords type={type} records={data.earlier} onOpen={(record) => setView({ name: 'record', id: record })} />
      </div>
    </>
  )
}
