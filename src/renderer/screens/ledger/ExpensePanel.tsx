import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ExpenseCategory, Method } from '../../../shared/ledger'
import { businessDate } from '../../../shared/time'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { INPUT, money } from '../purchases/common'
import { METHOD_NAMES } from './common'

const EMPTY = { categoryId: 0, amount: '', method: 'cash' as Method, note: '' }

/** Adds an expense to the day being shown. There is no date field of its own. */
export function ExpensePanel({ date, onSaved, onManage }: { date: string; onSaved: () => void; onManage: () => void }) {
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [f, setForm] = useState(EMPTY)
  const [newName, setNewName] = useState<string>()
  const [warned, setWarned] = useState(false)
  const first = useRef<HTMLSelectElement>(null)
  const { busy, run } = useAction()
  const toast = useToast()
  const otherDay = date !== businessDate()
  const set = (change: Partial<typeof f>) => { setForm({ ...f, ...change }); setWarned(false) }
  const load = async () => setCategories(await call('expenseCategories.list'))
  useEffect(() => { load().catch((e: Error) => toast(e.message, true)) }, [])

  const addCategory = () => run(async () => {
    const { id } = await call('expenseCategories.create', { name: newName! })
    await load()
    set({ categoryId: id })
    setNewName(undefined)
  }, 'Category added')

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      if (!f.categoryId) throw new Error('Choose the category.')
      const amountPaisa = money(f.amount, 'Amount')
      if (!amountPaisa) throw new Error('Enter the amount.')
      if (otherDay && !warned) return setWarned(true)
      await call('expenses.create', { categoryId: f.categoryId, amountPaisa, method: f.method, businessDate: date,
        ...(f.note.trim() && { note: f.note.trim() }) })
      toast('Expense saved')
      setForm(EMPTY)
      setWarned(false)
      first.current?.focus()
      onSaved()
    })
  }

  return (
    <section aria-label="Add expense" className="space-y-3 rounded border border-rule bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Add expense</h2>
        <div className="flex gap-2">
          <Button plain onClick={() => setNewName('')}>New category</Button>
          <Button plain onClick={onManage}>Manage categories</Button>
        </div>
      </div>
      {newName !== undefined && (
        <div className="flex max-w-md gap-2">
          <input autoFocus aria-label="New category name" placeholder="New category" value={newName} maxLength={60}
            className={`${INPUT} grow`} onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newName.trim()) void addCategory()
              if (e.key === 'Escape') setNewName(undefined)
            }} />
          <Button disabled={busy || !newName.trim()} onClick={() => void addCategory()}>Add</Button>
          <Button plain onClick={() => setNewName(undefined)}>Cancel</Button>
        </div>
      )}
      <form className="space-y-3" onSubmit={save}>
        <div className="grid gap-3 md:grid-cols-4">
          <label className="block">
            <span className="mb-1 block font-semibold">Category</span>
            <select ref={first} className={`${INPUT} w-full py-2`} value={f.categoryId} onChange={(e) => set({ categoryId: Number(e.target.value) })}>
              <option value={0}>Choose</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <Field label="Amount (Rs.)" inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
          <label className="block">
            <span className="mb-1 block font-semibold">Paid by</span>
            <select className={`${INPUT} w-full py-2`} value={f.method} onChange={(e) => set({ method: e.target.value as Method })}>
              {Object.entries(METHOD_NAMES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
          <Field label="Note" maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} />
        </div>
        {warned && <p role="alert" className="bg-amber-100 p-2">The date is {date}, not today.</p>}
        <Button type="submit" disabled={busy}>{warned ? 'Add anyway' : 'Add expense'} on {date}</Button>
      </form>
    </section>
  )
}
