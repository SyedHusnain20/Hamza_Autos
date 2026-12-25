import type { Database } from 'better-sqlite3'
import { DomainError } from '../../shared/errors'
import { businessDate } from '../../shared/time'
import { getSetting } from './settings'

/** Every dated entry goes through this: not in the future, and not before the first day of use. */
export function assertEntryDate(db: Database, date: string): void {
  if (date > businessDate()) throw new DomainError('FUTURE_DATE', `${date} is in the future. Choose today or an earlier date.`)
  const goLive = getSetting(db, 'go_live_date')
  if (goLive && date < goLive)
    throw new DomainError('BEFORE_GO_LIVE', `${date} is before the first day of use (${goLive}). Choose that day or later.`)
}
