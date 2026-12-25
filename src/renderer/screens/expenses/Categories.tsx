import { useEffect, useState, type FormEvent } from 'react'
import type { ExpenseCategory } from '../../../shared/ledger'
import { Button, call, useAction, useToast } from '../../ui'
import { INPUT } from '../purchases/common'

export function Categories({ onBack }: { onBack: () => void }) {
  const [list, setList] = useState<ExpenseCategory[]>([])
  const [name, setName] = useState('')
  const [edit, setEdit] = useState<{ id: number; name: string }>()
  const toast = useToast()
  const { busy, run } = useAction()
  const load = async () => setList(await call('expenseCategories.list'))
  useEffect(() => { load().catch((e: Error) => toast(e.message, true)) }, [])

  const change = (action: () => Promise<unknown>, done: string) => run(async () => { await action(); await load() }, done)
  const add = (e: FormEvent) => {
    e.preventDefault()
    void change(async () => { await call('expenseCategories.create', { name }); setName('') }, 'Added')
  }
  const rename = (e: FormEvent) => {
    e.preventDefault()
    if (edit) void change(async () => { await call('expenseCategories.rename', edit); setEdit(undefined) }, 'Renamed')
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Expense categories</h2>
        <Button plain onClick={onBack}>Back to expenses</Button>
      </div>
      <form onSubmit={add} className="flex gap-2">
        <input autoFocus aria-label="New category" placeholder="New category" value={name} maxLength={60}
          onChange={(e) => setName(e.target.value)} className={`${INPUT} grow`} />
        <Button type="submit" disabled={busy || !name.trim()}>Add</Button>
      </form>
      <ul className="border-t border-rule">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-2 border-b border-rule py-2">
            {edit?.id === c.id ? (
              <form onSubmit={rename} className="flex grow gap-2">
                <input autoFocus aria-label="New name" value={edit.name} maxLength={60} className={`${INPUT} grow`}
                  onChange={(e) => setEdit({ id: c.id, name: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Escape') setEdit(undefined) }} />
                <Button type="submit">Save</Button>
                <Button plain onClick={() => setEdit(undefined)}>Cancel</Button>
              </form>
            ) : (
              <>
                <span className={`grow ${c.archived ? 'line-through opacity-60' : ''}`}>{c.name}</span>
                <Button plain onClick={() => setEdit({ id: c.id, name: c.name })}>Rename</Button>
                <Button plain onClick={() => void change(() => call('expenseCategories.archive', { id: c.id, archived: !c.archived }), c.archived ? 'Restored' : 'Archived')}>
                  {c.archived ? 'Restore' : 'Archive'}
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
