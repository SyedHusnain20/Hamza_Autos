import { useState, type FormEvent } from 'react'
import { formatMoney } from '../../../shared/money'
import type { PartyDetail, PartyType } from '../../../shared/parties'
import { Button, Field, call, useAction } from '../../ui'
import { INPUT, PANEL, money } from '../purchases/common'

const WORDS = {
  supplier: { one: 'Supplier', due: 'we owe the supplier', advance: 'the supplier holds our advance' },
  customer: { one: 'Customer', due: 'the customer owes us', advance: 'we hold their advance' }
}

export function PartyForm({ type, party, onSaved, onCancel }: {
  type: PartyType; party?: PartyDetail; onSaved: (id: number) => void; onCancel: () => void
}) {
  const words = WORDS[type]
  const opening = party?.openingBalancePaisa ?? 0
  const [name, setName] = useState(party?.name ?? '')
  const [phone, setPhone] = useState(party?.phone ?? '')
  const [address, setAddress] = useState(party?.address ?? '')
  const [note, setNote] = useState(party?.note ?? '')
  const [amount, setAmount] = useState(opening ? formatMoney(Math.abs(opening)) : '')
  const [advance, setAdvance] = useState(opening < 0)
  const { busy, run } = useAction()

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      const paisa = money(amount, 'Opening balance')
      const fields = { name, phone, address, note, openingBalancePaisa: advance && paisa ? -paisa : paisa }
      if (party) await call(`${type}s.update`, { id: party.id, ...fields })
      const id = party ? party.id : (await call(`${type}s.create`, fields)).id
      onSaved(id)
    }, `${words.one} saved`)
  }

  return (
    <form onSubmit={save} className={`${PANEL} max-w-3xl space-y-3`}>
      <h2 className="text-lg font-semibold">{party ? 'Edit' : 'New'} {type}</h2>
      <div className="grid grid-cols-2 items-end gap-3">
        <Field label={`${words.one} name`} value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} />
        <Field label="Phone (optional)" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} />
        <Field label="Address (optional)" value={address} maxLength={150} onChange={(e) => setAddress(e.target.value)} />
        <div className="flex items-end gap-2">
          <Field label="Opening balance (Rs.)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <select aria-label="Opening balance is" className={`${INPUT} py-2`} value={advance ? 'advance' : 'due'} onChange={(e) => setAdvance(e.target.value === 'advance')}>
            <option value="due">{words.due}</option>
            <option value="advance">{words.advance}</option>
          </select>
        </div>
        <Field label="Note (optional)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>Save {type}</Button>
        <Button plain onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
