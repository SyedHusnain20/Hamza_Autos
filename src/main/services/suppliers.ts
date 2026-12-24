import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import type { SupplierDetail, SupplierRow } from '../../shared/purchases'
import { partyUpdate } from '../../shared/schemas/documents'
import { all, audit, one, run, write } from './db'
import { partyBalance, partyBalances } from './ledger'
import { unique } from './masters'

export function listSuppliers(db: Database, archived: boolean): SupplierRow[] {
  const balances = partyBalances(db, 'supplier')
  return all<{ id: number; name: string; phone: string; opening: number }>(db, `SELECT id, name, coalesce(phone, '') phone,
      opening_balance_paisa opening FROM suppliers WHERE archived = ? ORDER BY name COLLATE NOCASE`, archived ? 1 : 0)
    .map(({ opening, ...s }) => ({ ...s, archived, balancePaisa: opening + (balances.get(s.id) ?? 0) }))
}

export function getSupplier(db: Database, id: number): SupplierDetail {
  const s = one<Omit<SupplierDetail, 'balancePaisa' | 'archived'> & { archived: number }>(db, `SELECT id, name,
    coalesce(phone, '') phone, coalesce(address, '') address, coalesce(note, '') note,
    opening_balance_paisa openingBalancePaisa, archived FROM suppliers WHERE id = ?`, id)
  return { ...s, archived: s.archived === 1, balancePaisa: partyBalance(db, 'supplier', id) }
}

export function updateSupplier(db: Database, input: z.input<typeof partyUpdate>): void {
  const p = partyUpdate.parse(input)
  unique('NAME_DUPLICATE', () => write(db, () => {
    const old = getSupplier(db, p.id)
    run(db, 'UPDATE suppliers SET name = ?, phone = ?, address = ?, opening_balance_paisa = ?, note = ? WHERE id = ?',
      p.name, p.phone ?? null, p.address ?? null, p.openingBalancePaisa, p.note ?? null, p.id)
    // The opening balance is money, so a change to it is recorded
    if (old.openingBalancePaisa !== p.openingBalancePaisa)
      audit(db, 'opening_balance', 'suppliers', p.id, `${old.openingBalancePaisa} -> ${p.openingBalancePaisa}`)
  }))
}

export function archiveSupplier(db: Database, id: number, archived: boolean): void {
  write(db, () => {
    const s = getSupplier(db, id)
    if (archived && s.balancePaisa !== 0) throw new DomainError('PARTY_HAS_BALANCE')
    run(db, 'UPDATE suppliers SET archived = ? WHERE id = ?', archived ? 1 : 0, id)
  })
}
