import { useState, type FormEvent } from 'react'
import { formatMoney } from '../../../shared/money'
import type { SupplierDetail } from '../../../shared/purchases'
import { Button, Field, call, useAction } from '../../ui'
import { INPUT, money } from './common'

export function SupplierForm({ supplier, onSaved, onCancel }: {
  supplier?: SupplierDetail; onSaved: (id: number) => void; onCancel: () => void
}) {
  const opening = supplier?.openingBalancePaisa ?? 0
  const [name, setName] = useState(supplier?.name ?? '')
  const [phone, setPhone] = useState(supplier?.phone ?? '')
  const [address, setAddress] = useState(supplier?.address ?? '')
  const [note, setNote] = useState(supplier?.note ?? '')
  const [amount, setAmount] = useState(opening ? formatMoney(Math.abs(opening)) : '')
  const [advance, setAdvance] = useState(opening < 0)
  const { busy, run } = useAction()

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      const paisa = money(amount, 'Opening balance')
      const fields = { name, phone, address, note, openingBalancePaisa: advance && paisa ? -paisa : paisa }
      if (supplier) await call('suppliers.update', { id: supplier.id, ...fields })
      const id = supplier ? supplier.id : (await call('suppliers.create', fields)).id
      onSaved(id)
    }, 'Supplier saved')
  }

  return (
    <form onSubmit={save} className="max-w-xl space-y-3">
      <h2 className="text-lg font-semibold">{supplier ? 'Edit supplier' : 'New supplier'}</h2>
      <Field label="Supplier name" value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} />
      <Field label="Phone (optional)" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} />
      <Field label="Address (optional)" value={address} maxLength={150} onChange={(e) => setAddress(e.target.value)} />
      <div className="flex items-end gap-2">
        <Field label="Opening balance (Rs.)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select aria-label="Opening balance is" className={`${INPUT} py-2`} value={advance ? 'advance' : 'due'} onChange={(e) => setAdvance(e.target.value === 'advance')}>
          <option value="due">we owe the supplier</option>
          <option value="advance">the supplier holds our advance</option>
        </select>
      </div>
      <Field label="Note (optional)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>Save supplier</Button>
        <Button plain onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
