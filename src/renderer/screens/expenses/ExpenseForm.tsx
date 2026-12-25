import { useEffect, useState, type FormEvent } from 'react'
import type { ExpenseCategory, Method } from '../../../shared/ledger'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { METHOD_NAMES, rupees } from '../ledger/common'
import { INPUT, money } from '../purchases/common'

export function ExpenseForm({ onDone }: { onDone: () => void }) {
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [f, setForm] = useState({ categoryId: 0, amount: '', method: 'cash' as Method, date: businessDate(), note: '' })
  const [warning, setWarning] = useState('')
  const { busy, run } = useAction()
  const toast = useToast()
  const set = (change: Partial<typeof f>) => { setForm({ ...f, ...change }); setWarning('') }
  useEffect(() => {
    call('expenseCategories.list').then((all) => setCategories(all.filter((c) => !c.archived)), (e: Error) => toast(e.message, true))
  }, [])

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      if (!f.categoryId) throw new Error('Choose the category.')
      const amountPaisa = money(f.amount, 'Amount')
      if (!amountPaisa) throw new Error('Enter the amount.')
      const held = (await call('ledger.balances'))[f.method]
      // A warning only: the money may be there even if the books do not show it yet
      const doubts = [
        amountPaisa > held ? `This is more than the ${rupees(held)} shown in ${METHOD_NAMES[f.method].toLowerCase()}.` : '',
        f.date !== businessDate() ? `The date is ${f.date}, not today.` : ''
      ].filter(Boolean).join(' ')
      if (doubts && doubts !== warning) return setWarning(doubts)
      await call('expenses.create', { categoryId: f.categoryId, amountPaisa, method: f.method, businessDate: f.date,
        ...(f.note.trim() && { note: f.note.trim() }) })
      toast('Expense saved')
      onDone()
    })
  }

  return (
    <form className="max-w-md space-y-3" onSubmit={save}>
      <h2 className="text-lg font-semibold">New expense</h2>
      <label className="block font-semibold">Category
        <select autoFocus className={`${INPUT} block w-full`} value={f.categoryId} onChange={(e) => set({ categoryId: Number(e.target.value) })}>
          <option value={0}>Choose</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
      <Field label="Amount (Rs.)" inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
      <label className="block font-semibold">Paid by
        <select className={`${INPUT} block w-full`} value={f.method} onChange={(e) => set({ method: e.target.value as Method })}>
          {Object.entries(METHOD_NAMES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>
      <Field label="Date" type="date" required max={businessDate()} value={f.date} onChange={(e) => set({ date: e.target.value })} />
      <Field label="Note" maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} />
      {warning && <p role="alert" className="bg-amber-100 p-2">{warning}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>{warning ? 'Save anyway' : 'Save expense'}</Button>
        <Button plain onClick={onDone}>Cancel</Button>
      </div>
    </form>
  )
}
