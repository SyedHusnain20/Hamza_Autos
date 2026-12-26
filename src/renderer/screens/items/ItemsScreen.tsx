import { useState } from 'react'
import type { ItemRow } from '../../../shared/items'
import { call, useAction } from '../../ui'
import { Adjustments } from './Adjustments'
import { FixStock } from './FixStock'
import { History } from './History'
import { ItemForm, type FormMode } from './ItemForm'
import { EMPTY_FILTER, ItemList } from './ItemList'
import { Masters } from './Masters'

const TABS = [['items', 'Items'], ['adjustments', 'Adjustments'], ['item_names', 'Names'], ['companies', 'Companies'], ['warehouses', 'Warehouses']] as const
const SINGULAR = { item_names: 'name', companies: 'company', warehouses: 'warehouse' } as const

export function ItemsScreen() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('items')
  const [form, setForm] = useState<FormMode>()
  const [history, setHistory] = useState<Pick<ItemRow, 'id' | 'name' | 'company' | 'code'>>()
  const [fixing, setFixing] = useState<number>()
  const [filter, setFilter] = useState(EMPTY_FILTER) // kept while a form or history is open
  const { run } = useAction()

  if (form) return <ItemForm start={form} onClose={() => setForm(undefined)} />
  if (history) return <History item={history} onClose={() => setHistory(undefined)} />
  if (fixing) return <FixStock itemId={fixing} onDone={() => setFixing(undefined)} onCancel={() => setFixing(undefined)} />
  return (
    <div className="space-y-4">
      <div role="tablist" className="flex gap-4 border-b border-rule">
        {TABS.map(([key, label]) => (
          <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`-mb-px border-b-2 pb-1 ${tab === key ? 'border-cover font-semibold' : 'border-transparent'}`}>{label}</button>
        ))}
      </div>
      {tab === 'items' ? (
        <ItemList filter={filter} setFilter={setFilter} onNew={() => setForm({ mode: 'new' })} onHistory={setHistory} onFix={setFixing}
          onOpen={(mode, id) => void run(async () => setForm({ mode, item: await call('items.get', { id }) }))} />
      ) : tab === 'adjustments' ? <Adjustments onHistory={setHistory} />
        : <Masters key={tab} kind={tab} label={SINGULAR[tab]} />}
    </div>
  )
}
