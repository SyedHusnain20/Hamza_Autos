import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { ItemDetail, Master } from '../../../shared/items'
import { formatMoney, parseMoney } from '../../../shared/money'
import type { MasterKind } from '../../../shared/schemas/documents'
import { Button, Field, call, useAction, useToast } from '../../ui'
import { Combobox, findByName } from './Combobox'

const LAST_WAREHOUSES = 'lastWarehouses'
const remembered = (): number[] => {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(LAST_WAREHOUSES) ?? '[]')
    return Array.isArray(ids) ? ids.filter((i): i is number => typeof i === 'number') : []
  } catch {
    return []
  }
}

function count(text: string, what: string): number {
  if (!/^\d*$/.test(text.trim())) throw new Error(`${what} must be a whole number.`)
  return Number(text.trim())
}

export type FormMode = { mode: 'new' } | { mode: 'edit' | 'copy'; item: ItemDetail }

/** onCreated turns this into the quick add used by a purchase: no opening stock, and the new item is handed back. */
export function ItemForm({ start, onClose, onCreated }: { start: FormMode; onClose: () => void; onCreated?: (id: number) => void }) {
  const source = start.mode === 'new' ? undefined : start.item
  const [editing, setEditing] = useState(start.mode === 'edit' ? start.item : undefined)
  const [name, setName] = useState(source?.name ?? '')
  const [company, setCompany] = useState(source?.company ?? '')
  const [code, setCode] = useState(start.mode === 'edit' ? start.item.code : '')
  const [desc, setDesc] = useState(source?.description ?? '')
  const [houses, setHouses] = useState<number[]>(source?.warehouseIds ?? remembered())
  const [reorder, setReorder] = useState(source?.reorderLevel?.toString() ?? '')
  const [qty, setQty] = useState('')
  const [cost, setCost] = useState('')
  const [newHouse, setNewHouse] = useState('')
  const [askCost, setAskCost] = useState<boolean>()
  const [lists, setLists] = useState<Record<MasterKind, Master[]>>({ item_names: [], companies: [], warehouses: [] })
  const form = useRef<HTMLFormElement>(null)
  const toast = useToast()
  const { busy, run } = useAction()

  const load = async () => {
    const [item_names, companies, warehouses] = await Promise.all(
      (['item_names', 'companies', 'warehouses'] as const).map((kind) => call('masters.list', { kind })))
    setLists({ item_names: item_names!, companies: companies!, warehouses: warehouses! })
  }
  useEffect(() => { load().catch((e: Error) => toast(e.message, true)) }, [])

  const focusField = (label: string) => form.current?.querySelector<HTMLInputElement>(`[data-name="${label}"] input`)?.focus()
  useEffect(() => { if (start.mode === 'copy') focusField('code') }, [])

  const idOf = async (kind: MasterKind, text: string) =>
    findByName(lists[kind], text)?.id ?? (await call('masters.create', { kind, name: text })).id

  const addWarehouse = () => run(async () => {
    if (!newHouse.trim()) return
    const id = await idOf('warehouses', newHouse)
    await load()
    setHouses((h) => [...new Set([...h, id])])
    setNewHouse('')
  })

  /** next = keep the form open for the following item. costConfirmed = opening cost of 0 is intended. */
  const save = (next: boolean, costConfirmed = false) => run(async () => {
    if (!name.trim()) throw new Error('Choose or type a name.')
    if (!company.trim()) throw new Error('Choose or type a company.')
    if (!code.trim()) throw new Error('Enter the code.')
    const warehouseIds = houses.filter((h) => lists.warehouses.some((w) => w.id === h))
    if (!warehouseIds.length) throw new Error('Choose at least one warehouse.')
    const openingQty = editing || onCreated ? 0 : count(qty, 'Opening quantity')
    const unit = parseMoney(cost.trim() || '0')
    if (unit === null) throw new Error('Cost per piece is not an amount. Type numbers only.')
    const reorderLevel = reorder.trim() ? count(reorder, 'Reorder level') : undefined
    if (openingQty > 0 && unit === 0 && !costConfirmed) { setAskCost(next); return }

    const fields = {
      nameId: await idOf('item_names', name), companyId: await idOf('companies', company),
      code, description: desc.trim() || undefined, warehouseIds, reorderLevel
    }
    await load() // so that a retry finds any name or company that was just added
    let createdId: number | undefined
    if (editing) await call('items.update', { id: editing.id, ...fields })
    else {
      createdId = (await call('items.create', { ...fields, openingQty, openingUnitCostPaisa: openingQty ? unit : 0 })).id
    }
    try { localStorage.setItem(LAST_WAREHOUSES, JSON.stringify(warehouseIds)) } catch { /* only a convenience */ }
    setAskCost(undefined)
    toast(`Saved: ${name.trim()} - ${company.trim()} - ${code.trim()}`)
    if (onCreated && createdId) return onCreated(createdId)
    if (!next) return onClose()
    setCode(''); setDesc(''); setQty(''); setCost(''); setReorder('')
    focusField('code')
  })

  const duplicate = () => {
    setEditing(undefined); setCode(''); setQty(''); setCost('')
    focusField('code')
  }

  // Enter goes to the next field, Ctrl+Enter saves (and adds the next item when creating)
  const keys = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    if (e.ctrlKey) return void save(!editing && !onCreated)
    const fields = [...e.currentTarget.querySelectorAll<HTMLInputElement>('[data-field]')]
    // The warehouse ticks count as one field: Enter leaves all of them together
    const inGroup = e.target.type === 'checkbox'
    const after = fields.slice(fields.indexOf(e.target) + 1).find((f) => !inGroup || f.type !== 'checkbox')
    if (after) after.focus()
    else void save(!editing && !onCreated)
  }

  const input = (key: string, label: string, value: string, set: (v: string) => void, extra: object = {}) => (
    <div data-name={key}><Field data-field="" label={label} value={value} onChange={(e) => set(e.target.value)} {...extra} /></div>
  )
  const unit = parseMoney(cost)
  const total = unit !== null && /^\d+$/.test(qty) ? unit * Number(qty) : 0

  return (
    <form ref={form} onKeyDown={keys} onSubmit={(e) => e.preventDefault()} className="max-w-3xl space-y-4">
      <h2 className="text-lg font-semibold">{editing ? 'Edit item' : 'New item'}</h2>
      <div className="grid grid-cols-2 gap-4">
        <Combobox label="Name" value={name} options={lists.item_names} onChange={setName} autoFocus={start.mode !== 'copy'} />
        <Combobox label="Company" value={company} options={lists.companies} onChange={setCompany} />
        {input('code', 'Code', code, setCode, { maxLength: 40 })}
        {input('desc', 'Description (optional)', desc, setDesc, { maxLength: 60 })}
      </div>
      <fieldset>
        <legend className="mb-1 font-semibold">Warehouses (at least one)</legend>
        <div className="flex flex-wrap items-center gap-2">
          {lists.warehouses.filter((w) => !w.archived || houses.includes(w.id)).map((w) => (
            <label key={w.id} className={`flex gap-2 rounded-full border px-3 py-1 ${houses.includes(w.id) ? 'border-action bg-action text-white' : 'border-rule bg-white'}`}>
              <input type="checkbox" data-field="" checked={houses.includes(w.id)}
                onChange={(e) => setHouses((h) => (e.target.checked ? [...h, w.id] : h.filter((x) => x !== w.id)))} />
              {w.name}
            </label>
          ))}
          <input aria-label="New warehouse" placeholder="New warehouse" value={newHouse} maxLength={60}
            className="w-44 rounded border border-rule bg-white px-3 py-1" onChange={(e) => setNewHouse(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); void addWarehouse() } }} />
          <Button plain onClick={() => void addWarehouse()}>Add</Button>
        </div>
      </fieldset>
      <div className="grid grid-cols-3 gap-4">
        {!editing && !onCreated && input('qty', 'Opening quantity', qty, setQty, { inputMode: 'numeric' })}
        {!editing && !onCreated && input('cost', 'Cost per piece (Rs.)', cost, setCost, { inputMode: 'decimal' })}
        {input('reorder', 'Reorder level (optional)', reorder, setReorder, { inputMode: 'numeric' })}
      </div>
      {total > 0 && Number.isSafeInteger(total) && <p>Opening stock value: Rs. {formatMoney(total)}</p>}
      {editing && <p>In stock: {editing.qty}. Quantity changes only through purchases, sales, returns and adjustments.</p>}
      {askCost !== undefined && (
        <div role="alert" className="space-y-2 rounded border border-cover bg-amber-100 p-3">
          <p>There is no cost for this opening stock, so profit on it will be overstated.</p>
          <div className="flex gap-2">
            <Button onClick={() => void save(askCost, true)}>Save without cost</Button>
            <Button plain onClick={() => { setAskCost(undefined); focusField('cost') }}>Enter the cost</Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {!editing && !onCreated && <Button disabled={busy} onClick={() => void save(true)}>Save and add next</Button>}
        <Button plain={!editing && !onCreated} disabled={busy} onClick={() => void save(false)}>{onCreated ? 'Save and use' : 'Save and close'}</Button>
        {editing && <Button plain onClick={duplicate}>Duplicate item</Button>}
        <Button plain onClick={onClose}>Close</Button>
      </div>
      <p className="text-sm">Enter: next field. Ctrl+Enter: save.</p>
    </form>
  )
}
