import { useId, useRef, useState, type KeyboardEvent } from 'react'
import type { Master } from '../../../shared/items'

export const findByName = (list: Master[], text: string) => {
  const wanted = text.trim().replace(/\s+/g, ' ').toLowerCase()
  return list.find((m) => m.name.toLowerCase() === wanted)
}

/** Type to search. A name that does not exist yet is kept and created when the item is saved. */
export function Combobox({ label, value, options, onChange, autoFocus }: {
  label: string; value: string; options: Master[]; onChange: (text: string) => void; autoFocus?: boolean
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const typed = value.trim()
  const exact = findByName(options, typed)
  // Read on blur: after Enter the focus moves before React has drawn the picked name
  const latest = useRef(value)
  latest.current = value
  const matches = options.filter((o) => !o.archived && o.name.toLowerCase().includes(typed.toLowerCase()))
    .sort((a, b) => Number(b.id === exact?.id) - Number(a.id === exact?.id)).slice(0, 8)
  const choices = [...matches.map((m) => m.name), ...(typed && !exact ? [typed] : [])]
  const isNew = (index: number) => index >= matches.length

  const pick = (name: string) => { latest.current = name; onChange(name); setOpen(false) }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      setAt((i) => Math.max(0, Math.min(choices.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))))
    }
    // No preventDefault on Enter: the form then moves to the next field
    if (e.key === 'Enter' && !e.ctrlKey && open && typed && choices[at]) pick(choices[at])
    if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) }
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      <input id={id} data-field autoFocus={autoFocus} autoComplete="off" value={value} maxLength={60}
        className="w-full rounded border border-rule bg-white px-3 py-2"
        onChange={(e) => { onChange(e.target.value); setOpen(true); setAt(0) }}
        onBlur={() => {
          setOpen(false)
          const hit = findByName(options, latest.current)
          if (hit) onChange(hit.name)
        }}
        onKeyDown={keys} />
      {open && choices.length > 0 && (
        <ul className="absolute z-20 max-h-60 w-full overflow-auto border border-rule bg-white shadow">
          {choices.map((name, i) => (
            <li key={name}>
              <button type="button" tabIndex={-1} className={`w-full px-3 py-1.5 text-left ${i === at ? 'bg-rule' : ''}`}
                onMouseDown={(e) => { e.preventDefault(); pick(name) }}>
                {isNew(i) ? `Add “${name}” as new` : name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {typed && !exact && !open && <p className="text-sm text-cover">New: will be added when you save</p>}
      {exact?.archived === 1 && <p className="text-sm text-cover">This one is archived</p>}
    </div>
  )
}
