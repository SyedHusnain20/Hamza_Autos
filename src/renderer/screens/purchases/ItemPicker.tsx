import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import type { ItemRow } from '../../../shared/items'
import { formatMoney } from '../../../shared/money'
import { call, useToast } from '../../ui'
import { INPUT } from './common'

export function ItemPicker({ inputRef, onPick, selling }: {
  inputRef: RefObject<HTMLInputElement | null>; onPick: (item: ItemRow) => void
  /** Also show the last selling price and mark empty items. */
  selling?: boolean
}) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<ItemRow[]>([])
  const [at, setAt] = useState(0)
  const request = useRef(0)
  const toast = useToast()

  useEffect(() => {
    const mine = ++request.current
    setFound([])
    if (!text.trim()) return
    call('items.list', { text, warehouseIds: [], stock: 'all', archived: false })
      .then((rows) => { if (mine === request.current) { setFound(rows.slice(0, 10)); setAt(0) } }, (e: Error) => toast(e.message, true))
  }, [text])

  const pick = (item: ItemRow) => { setText(''); onPick(item) }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(found.length - 1, i + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)) }
    if (e.key === 'Enter' && !e.ctrlKey && found[at]) { e.preventDefault(); pick(found[at]) }
    if (e.key === 'Escape') setText('')
  }

  return (
    <div className="relative grow">
      <input ref={inputRef} aria-label="Add item" placeholder="Add item: type name, company or code, then Enter" value={text}
        maxLength={100} autoComplete="off" onChange={(e) => setText(e.target.value)} onKeyDown={keys} className={`${INPUT} w-full`} />
      {text.trim() && found.length > 0 && (
        <ul className="absolute z-20 w-full border border-rule bg-white shadow">
          {found.map((r, i) => (
            <li key={r.id}>
              <button type="button" tabIndex={-1} onClick={() => pick(r)}
                className={`flex w-full gap-3 px-3 py-1.5 text-left ${i === at ? 'bg-rule' : ''}`}>
                <span className="grow">{r.name} - {r.company} - {r.code} <span className="text-sm">{r.description}</span></span>
                <span className="text-sm">
                  {r.warehouses} · {selling && r.qty === 0 ? <b className="text-cover">Out of stock</b> : `${r.qty} in stock`}
                  {selling && r.lastSoldPaisa !== null && ` · last sold ${formatMoney(r.lastSoldPaisa)}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
