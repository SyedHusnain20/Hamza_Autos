import { useEffect, useMemo, useRef, useState } from 'react'
import type { ItemFilter, ItemRow, Master } from '../../../shared/items'
import { formatMoney } from '../../../shared/money'
import { Button, call, useAction, useToast } from '../../ui'

const ROW = 40 // every row has this height, so only the visible ones need to be drawn
const COLUMNS = [
  ['name', 'Name'], ['company', 'Company'], ['code', 'Code'], ['description', 'Description'],
  ['warehouses', 'Warehouses'], ['qty', 'Qty'], ['avgPaisa', 'Avg cost'], ['valuePaisa', 'Value']
] as const
type SortKey = (typeof COLUMNS)[number][0]
const GRID = 'grid grid-cols-[1.3fr_1.1fr_1fr_1.2fr_1.2fr_4rem_6rem_7rem] items-center gap-2 px-2'
const RIGHT: readonly string[] = ['qty', 'avgPaisa', 'valuePaisa']
const compare = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare

export const EMPTY_FILTER: ItemFilter = { text: '', warehouseIds: [], stock: 'all', archived: false }

export function ItemList({ filter, setFilter, onNew, onOpen, onHistory, onFix }: {
  filter: ItemFilter; setFilter: (f: ItemFilter) => void
  onNew: () => void; onOpen: (mode: 'edit' | 'copy', id: number) => void; onHistory: (row: ItemRow) => void; onFix: (id: number) => void
}) {
  const [rows, setRows] = useState<ItemRow[]>([])
  const [lists, setLists] = useState<{ names: Master[]; companies: Master[]; houses: Master[] }>({ names: [], companies: [], houses: [] })
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>()
  const [selected, setSelected] = useState<number>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [top, setTop] = useState(0)
  const [version, setVersion] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const request = useRef(0)
  const toast = useToast()
  const { run } = useAction()
  const fail = (e: Error) => toast(e.message, true)

  useEffect(() => {
    Promise.all((['item_names', 'companies', 'warehouses'] as const).map((kind) => call('masters.list', { kind })))
      .then(([names, companies, houses]) => setLists({ names: names!, companies: companies!, houses: houses! }), fail)
  }, [])
  useEffect(() => {
    const mine = ++request.current
    // A slow earlier answer must not replace a newer one
    call('items.list', filter).then((r) => { if (mine === request.current) setRows(r) }, fail)
  }, [filter, version])
  useEffect(() => { setSelected(undefined); setConfirmDelete(false); setTop(0); box.current?.scrollTo(0, 0) }, [filter, sort])

  const sorted = useMemo(() => {
    if (!sort) return rows // the database order: name, company, code
    const { key, down } = sort
    return [...rows].sort((a, b) => (RIGHT.includes(key) ? Number(a[key]) - Number(b[key]) : compare(String(a[key]), String(b[key]))) * (down ? -1 : 1))
  }, [rows, sort])

  const row = rows.find((r) => r.id === selected)
  const first = Math.max(0, Math.floor(top / ROW) - 5)
  const visible = sorted.slice(first, first + 40)
  const change = (part: Partial<ItemFilter>) => setFilter({ ...filter, ...part })

  const act = (action: () => Promise<unknown>, done: string) => run(async () => {
    await action()
    setSelected(undefined); setConfirmDelete(false); setVersion((v) => v + 1)
  }, done)

  const choose = (label: string, value: number | undefined, list: Master[], set: (id: number | undefined) => void) => (
    <select aria-label={label} className="rounded border border-rule bg-white px-2 py-1.5" value={value ?? ''}
      onChange={(e) => set(e.target.value ? Number(e.target.value) : undefined)}>
      <option value="">{label}: all</option>
      {list.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
    </select>
  )

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input autoFocus aria-label="Search items" placeholder="Search name, company, code, description, warehouse"
          value={filter.text} maxLength={100} onChange={(e) => change({ text: e.target.value })}
          className="grow rounded border border-rule bg-white px-3 py-2" />
        <Button onClick={onNew}>New item</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {choose('Name', filter.nameId, lists.names, (nameId) => change({ nameId }))}
        {choose('Company', filter.companyId, lists.companies, (companyId) => change({ companyId }))}
        <select aria-label="Stock" className="rounded border border-rule bg-white px-2 py-1.5" value={filter.stock}
          onChange={(e) => change({ stock: e.target.value as ItemFilter['stock'] })}>
          <option value="all">Stock: all</option>
          <option value="zero">Out of stock</option>
          <option value="low">Low stock</option>
          <option value="missingCost">Missing cost</option>
        </select>
        <label className="flex gap-1"><input type="checkbox" checked={filter.archived} onChange={(e) => change({ archived: e.target.checked })} /> Archived</label>
        {lists.houses.map((w) => {
          const on = filter.warehouseIds.includes(w.id)
          return (
            <button key={w.id} type="button" aria-pressed={on}
              className={`rounded-full border px-3 py-1 ${on ? 'border-action bg-action text-white' : 'border-rule bg-white'}`}
              onClick={() => change({ warehouseIds: on ? filter.warehouseIds.filter((x) => x !== w.id) : [...filter.warehouseIds, w.id] })}>
              {w.name}
            </button>
          )
        })}
        <button type="button" className="underline" onClick={() => setFilter(EMPTY_FILTER)}>Clear</button>
      </div>
      <div className="flex min-h-10 flex-wrap items-center gap-2">
        <p className="mr-auto" data-testid="item-count">{rows.length} {rows.length === 1 ? 'item' : 'items'}</p>
        {row && confirmDelete && (
          <>
            <span>Delete {row.name} - {row.company} - {row.code} for good?</span>
            <Button onClick={() => void act(() => call('items.delete', { id: row.id }), 'Item deleted')}>Yes, delete</Button>
            <Button plain onClick={() => setConfirmDelete(false)}>No</Button>
          </>
        )}
        {row && !confirmDelete && (
          <>
            <Button plain onClick={() => onOpen('edit', row.id)}>Edit</Button>
            <Button plain onClick={() => onOpen('copy', row.id)}>Duplicate</Button>
            <Button plain onClick={() => onHistory(row)}>History</Button>
            <Button plain onClick={() => onFix(row.id)}>Fix stock</Button>
            <Button plain onClick={() => void act(() => call('items.archive', { id: row.id, archived: !row.archived }), row.archived ? 'Item restored' : 'Item archived')}>
              {row.archived ? 'Restore' : 'Archive'}
            </Button>
            <Button plain onClick={() => setConfirmDelete(true)}>Delete</Button>
          </>
        )}
      </div>
      <div className="border border-rule">
        <div className={`${GRID} border-b border-rule py-2 text-sm font-semibold`}>
          {COLUMNS.map(([key, label]) => (
            <button key={key} type="button" className={RIGHT.includes(key) ? 'text-right' : 'text-left'}
              onClick={() => setSort({ key, down: sort?.key === key && !sort.down })}>
              {label}{sort?.key === key ? (sort.down ? ' ↓' : ' ↑') : ''}
            </button>
          ))}
        </div>
        <div ref={box} onScroll={(e) => setTop(e.currentTarget.scrollTop)} className="h-[calc(100vh-27rem)] min-h-60 overflow-auto">
          <div style={{ height: sorted.length * ROW, paddingTop: first * ROW }} className="box-border">
            {visible.map((r) => (
              <div key={r.id} role="button" tabIndex={0} data-testid="item-row" style={{ height: ROW }}
                className={`${GRID} cursor-pointer border-b border-rule ${r.id === selected ? 'bg-rule' : ''}`}
                onClick={() => { setSelected(r.id); setConfirmDelete(false) }}
                onDoubleClick={() => onOpen('edit', r.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onOpen('edit', r.id)
                  if (e.key === ' ') { e.preventDefault(); setSelected(r.id) }
                }}>
                {COLUMNS.map(([key]) => {
                  const text = key === 'avgPaisa' || key === 'valuePaisa' ? formatMoney(r[key]) : String(r[key])
                  const flag = key === 'avgPaisa' && r.missingCost
                  const low = key === 'qty' && r.reorderLevel !== null && r.qty <= r.reorderLevel
                  return (
                    <span key={key} title={text} className={`truncate ${RIGHT.includes(key) ? 'text-right' : ''} ${flag || low ? 'font-semibold text-cover' : ''}`}>
                      {flag && r.avgPaisa === 0 && r.qty > 0 ? 'No cost' : text}
                    </span>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
