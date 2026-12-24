import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import { itemInput, partyInput } from '../../shared/schemas/documents'
import { all, one, run, write } from './db'
import { move } from './stock'

function unique<T>(code: 'ITEM_DUPLICATE' | 'NAME_DUPLICATE', fn: () => T): T {
  try {
    return fn()
  } catch (e) {
    if ((e as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') throw new DomainError(code)
    throw e
  }
}

export function createMaster(db: Database, table: 'item_names' | 'companies' | 'warehouses', name: string): number {
  const clean = name.trim()
  if (!clean) throw new Error('Name is required')
  return unique('NAME_DUPLICATE', () => run(db, `INSERT INTO ${table} (name, created_at) VALUES (?, ?)`, clean, Date.now()))
}

export function createParty(db: Database, table: 'customers' | 'suppliers', input: z.input<typeof partyInput>): number {
  const p = partyInput.parse(input)
  return unique('NAME_DUPLICATE', () => run(db,
    `INSERT INTO ${table} (name, phone, address, opening_balance_paisa, note, created_at) VALUES (?,?,?,?,?,?)`,
    p.name, p.phone ?? null, p.address ?? null, p.openingBalancePaisa, p.note ?? null, Date.now()))
}

export function createItem(db: Database, input: z.input<typeof itemInput>): number {
  const p = itemInput.parse(input)
  return unique('ITEM_DUPLICATE', () => write(db, () => {
    const name = one<{ name: string }>(db, 'SELECT name FROM item_names WHERE id = ?', p.nameId).name
    const company = one<{ name: string }>(db, 'SELECT name FROM companies WHERE id = ?', p.companyId).name
    const ids = [...new Set(p.warehouseIds)]
    const houses = all<{ name: string }>(db, `SELECT name FROM warehouses WHERE id IN (${ids.map(() => '?')})`, ...ids)
    if (houses.length !== ids.length) throw new DomainError('NOT_FOUND', 'Warehouse not found')
    const search = [name, company, p.code, p.description ?? '', ...houses.map((h) => h.name)].join(' ').toLowerCase()
    const now = Date.now()
    const id = run(db, `INSERT INTO items (name_id, company_id, code, description, reorder_level, search_text, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?)`, p.nameId, p.companyId, p.code, p.description ?? null, p.reorderLevel ?? null, search, now, now)
    for (const w of ids) run(db, 'INSERT INTO item_warehouses (item_id, warehouse_id) VALUES (?,?)', id, w)
    if (p.openingQty > 0) move(db, id, p.openingQty, safe(p.openingQty * p.openingUnitCostPaisa), 'opening', 'items', id)
    return id
  }))
}
