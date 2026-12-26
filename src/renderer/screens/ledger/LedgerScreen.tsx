import { useState } from 'react'
import { Button } from '../../ui'
import { DayView } from './DayView'
import { MovesView } from './MovesView'
import { ProfitView } from './ProfitView'

export function LedgerScreen() {
  const [view, setView] = useState<'day' | 'profit' | 'moves'>('day')
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button plain={view !== 'day'} aria-pressed={view === 'day'} onClick={() => setView('day')}>Day book</Button>
        <Button plain={view !== 'profit'} aria-pressed={view === 'profit'} onClick={() => setView('profit')}>Profit and loss</Button>
        <Button plain={view !== 'moves'} aria-pressed={view === 'moves'} onClick={() => setView('moves')}>Transfers and owner money</Button>
      </div>
      {view === 'day' ? <DayView /> : view === 'profit' ? <ProfitView /> : <MovesView />}
    </div>
  )
}
