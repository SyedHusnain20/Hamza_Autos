import { useState } from 'react'
import { Button } from '../../ui'
import { DayView } from './DayView'
import { ProfitView } from './ProfitView'

export function LedgerScreen() {
  const [view, setView] = useState<'day' | 'profit'>('day')
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button plain={view !== 'day'} aria-pressed={view === 'day'} onClick={() => setView('day')}>Day book</Button>
        <Button plain={view !== 'profit'} aria-pressed={view === 'profit'} onClick={() => setView('profit')}>Profit and loss</Button>
      </div>
      {view === 'day' ? <DayView /> : <ProfitView />}
    </div>
  )
}
