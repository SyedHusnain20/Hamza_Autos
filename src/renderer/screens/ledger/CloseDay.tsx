import { useState, type FormEvent } from 'react'
import { formatMoney, parseMoney } from '../../../shared/money'
import type { Day } from '../../../shared/ledger'
import { Button, Field, call, useAction } from '../../ui'
import { money } from '../purchases/common'
import { rupees } from './common'

const difference = (counted: number, expected: number) =>
  counted === expected ? 'Matches' : counted > expected ? `Over by ${rupees(counted - expected)}` : `Short by ${rupees(expected - counted)}`

export function CloseDay({ day, onSaved }: { day: Day; onSaved: () => Promise<void> }) {
  const [counted, setCounted] = useState('')
  const [note, setNote] = useState('')
  const { busy, run } = useAction()
  const expected = day.cash.find((c) => c.method === 'cash')!.closing
  const typed = counted.trim() ? parseMoney(counted) : null
  const old = day.closing

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      if (!counted.trim()) throw new Error('Enter the cash you counted.')
      await call('ledger.closeDay', { date: day.date, countedPaisa: money(counted, 'Counted cash'), ...(note.trim() && { note: note.trim() }) })
      setCounted(''); setNote('')
      await onSaved()
    }, old ? 'Day closed again' : 'Day closed')
  }

  return (
    <section aria-label="Close day" className="max-w-xl space-y-2 rounded border border-rule bg-white p-4">
      <h2 className="text-lg font-semibold">Close day</h2>
      {old && (
        <div data-testid="closing">
          <p>Closed: expected {rupees(old.expected)}, counted {rupees(old.counted)}. <b>{difference(old.counted, old.expected)}.</b></p>
          {old.note && <p>Note: {old.note}</p>}
          {old.expectedNow !== old.expected && (
            <p role="alert" className="bg-amber-100 p-2">
              Entries changed after closing. The app now expects {rupees(old.expectedNow)}: {difference(old.counted, old.expectedNow).toLowerCase()}.
            </p>
          )}
        </div>
      )}
      <form onSubmit={save} className="space-y-2">
        <p>Cash expected now: <b>Rs. {formatMoney(expected)}</b></p>
        <Field label="Cash counted (Rs.)" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} />
        {typed !== null && <p>{difference(typed, expected)}</p>}
        <Field label="Note (optional)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        <Button type="submit" disabled={busy}>{old ? 'Close again' : 'Close day'}</Button>
      </form>
      <p className="text-sm">Closing records the count. It does not change the cash figures or lock the day.</p>
    </section>
  )
}
