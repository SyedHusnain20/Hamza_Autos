import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import type { PartyDetail, PartyRow, PartyType } from '../../shared/parties'
import { partyUpdate } from '../../shared/schemas/documents'
import { businessDate } from '../../shared/time'
import { all, audit, one, run, write } from './db'
import { partyActivity, partyBalance } from './ledger'
import { unique } from './masters'

/** Walk-in is left out: it has no khata and cannot be changed. */
const REAL: Record<PartyType, string> = { customer: 'is_walk_in = 0', supplier: '1' }

export function assertNotWalkIn(db: Database, type: PartyType, id: number) {
  if (type === 'customer' && one<{ w: number }>(db, 'SELECT is_walk_in w FROM customers WHERE id = ?', id).w)
    throw new DomainError('WALK_IN_FIXED')
}

export function listParties(db: Database, type: PartyType, archived: boolean): PartyRow[] {
  const activity = partyActivity(db, type)
  return all<{ id: number; name: string; phone: string; opening: number; created: number }>(db,
    `SELECT id, name, coalesce(phone, '') phone, opening_balance_paisa opening, created_at created
      FROM ${type}s WHERE archived = ? AND ${REAL[type]} ORDER BY name COLLATE NOCASE`, archived ? 1 : 0)
    .map(({ opening, created, ...p }) => ({
      ...p, archived, balancePaisa: opening + (activity.get(p.id)?.amount ?? 0), lastDate: activity.get(p.id)?.last ?? businessDate(created)
    }))
}

export function getParty(db: Database, type: PartyType, id: number): PartyDetail {
  assertNotWalkIn(db, type, id)
  const p = one<Omit<PartyDetail, 'balancePaisa' | 'archived'> & { archived: number }>(db, `SELECT id, name,
    coalesce(phone, '') phone, coalesce(address, '') address, coalesce(note, '') note,
    opening_balance_paisa openingBalancePaisa, archived FROM ${type}s WHERE id = ?`, id)
  return { ...p, archived: p.archived === 1, balancePaisa: partyBalance(db, type, id) }
}

export function updateParty(db: Database, type: PartyType, input: z.input<typeof partyUpdate>): void {
  const p = partyUpdate.parse(input)
  unique('NAME_DUPLICATE', () => write(db, () => {
    const old = getParty(db, type, p.id)
    run(db, `UPDATE ${type}s SET name = ?, phone = ?, address = ?, opening_balance_paisa = ?, note = ? WHERE id = ?`,
      p.name, p.phone ?? null, p.address ?? null, p.openingBalancePaisa, p.note ?? null, p.id)
    // The opening balance is money, so a change to it is recorded
    if (old.openingBalancePaisa !== p.openingBalancePaisa)
      audit(db, 'opening_balance', `${type}s`, p.id, `${old.openingBalancePaisa} -> ${p.openingBalancePaisa}`)
  }))
}

export function archiveParty(db: Database, type: PartyType, id: number, archived: boolean): void {
  write(db, () => {
    const p = getParty(db, type, id)
    if (archived && p.balancePaisa !== 0) throw new DomainError('PARTY_HAS_BALANCE')
    run(db, `UPDATE ${type}s SET archived = ? WHERE id = ?`, archived ? 1 : 0, id)
  })
}
