import { useEffect, useState, type FormEvent } from 'react'
import type { Master } from '../../../shared/items'
import type { MasterKind } from '../../../shared/schemas/documents'
import { Button, call, useAction, useToast } from '../../ui'

export function Masters({ kind, label }: { kind: MasterKind; label: string }) {
  const [list, setList] = useState<Master[]>([])
  const [name, setName] = useState('')
  const [edit, setEdit] = useState<{ id: number; name: string }>()
  const toast = useToast()
  const { busy, run } = useAction()
  const load = async () => setList(await call('masters.list', { kind }))
  useEffect(() => { load().catch((e: Error) => toast(e.message, true)) }, [])

  const change = (action: () => Promise<unknown>, done: string) => run(async () => { await action(); await load() }, done)
  const add = (e: FormEvent) => {
    e.preventDefault()
    void change(async () => { await call('masters.create', { kind, name }); setName('') }, 'Added')
  }
  const rename = (e: FormEvent) => {
    e.preventDefault()
    if (edit) void change(async () => { await call('masters.rename', { kind, ...edit }); setEdit(undefined) }, 'Renamed')
  }
  const box = 'rounded border border-rule bg-white px-3 py-1.5'

  return (
    <div className="max-w-2xl space-y-4">
      <form onSubmit={add} className="flex gap-2">
        <input autoFocus aria-label={`New ${label}`} placeholder={`New ${label}`} value={name} maxLength={60}
          onChange={(e) => setName(e.target.value)} className={`${box} grow`} />
        <Button type="submit" disabled={busy || !name.trim()}>Add</Button>
      </form>
      <ul className="border-t border-rule">
        {list.map((m) => (
          <li key={m.id} className="flex items-center gap-2 border-b border-rule py-2">
            {edit?.id === m.id ? (
              <form onSubmit={rename} className="flex grow gap-2">
                <input autoFocus aria-label="New name" value={edit.name} maxLength={60} className={`${box} grow`}
                  onChange={(e) => setEdit({ id: m.id, name: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Escape') setEdit(undefined) }} />
                <Button type="submit">Save</Button>
                <Button plain onClick={() => setEdit(undefined)}>Cancel</Button>
              </form>
            ) : (
              <>
                <span className={`grow ${m.archived ? 'line-through opacity-60' : ''}`}>{m.name}</span>
                <span className="text-sm">{m.items} {m.items === 1 ? 'item' : 'items'}</span>
                <Button plain onClick={() => setEdit({ id: m.id, name: m.name })}>Rename</Button>
                <Button plain onClick={() => void change(() => call('masters.archive', { kind, id: m.id, archived: !m.archived }), m.archived ? 'Restored' : 'Archived')}>
                  {m.archived ? 'Restore' : 'Archive'}
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
