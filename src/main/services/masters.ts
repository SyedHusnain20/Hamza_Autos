import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import { itemInput, partyInput, type MasterKind } from '../../shared/schemas/documents'
import { all, one, run, write } from './db'
import { move } from './stock'

export function unique<T>(code: 'ITEM_DUPLICATE' | 'NAME_DUPLICATE', fn: () => T): T {
  try {
    return fn()
  } catch (e) {
    if ((e as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') throw new DomainError(code)
    throw e
  }
}

const cleanName = (name: string) => {
  const clean = name.trim().replace(/\s+/g, ' ')
  if (!clean) throw new DomainError('INVALID_INPUT', 'Name is required')
  return clean
}

/** Rebuilds the text that item search looks in (section 3.2). Call after any change that affects it. */
export function refreshSearch(db: Database, where: string, ...args: unknown[]) {
  run(db, `UPDATE items SET search_text = (
    SELECT lower(n.name || ' ' || c.name || ' ' || items.code || ' ' || coalesce(items.description, '') || ' ' ||
      coalesce((SELECT group_concat(w.name, ' ') FROM item_warehouses iw JOIN warehouses w ON w.id = iw.warehouse_id
        WHERE iw.item_id = items.id), ''))
    FROM item_names n, companies c WHERE n.id = items.name_id AND c.id = items.company_id)
    WHERE ${where}`, ...args)
}

const USED_BY: Record<MasterKind, string> = {
  item_names: 'SELECT count(*) FROM items WHERE name_id = m.id',
  companies: 'SELECT count(*) FROM items WHERE company_id = m.id',
  warehouses: 'SELECT count(*) FROM item_warehouses WHERE warehouse_id = m.id'
}
const AFFECTS: Record<MasterKind, string> = {
  item_names: 'name_id = ?',
  companies: 'company_id = ?',
  warehouses: 'id IN (SELECT item_id FROM item_warehouses WHERE warehouse_id = ?)'
}

export const listMasters = (db: Database, kind: MasterKind) =>
  all<{ id: number; name: string; archived: number; items: number }>(db,
    `SELECT m.id, m.name, m.archived, (${USED_BY[kind]}) items FROM ${kind} m ORDER BY m.name COLLATE NOCASE`)

export function createMaster(db: Database, kind: MasterKind, name: string): number {
  return unique('NAME_DUPLICATE', () =>
    run(db, `INSERT INTO ${kind} (name, created_at) VALUES (?, ?)`, cleanName(name), Date.now()))
}

export function renameMaster(db: Database, kind: MasterKind, id: number, name: string): void {
  unique('NAME_DUPLICATE', () => write(db, () => {
    one(db, `SELECT id FROM ${kind} WHERE id = ?`, id)
    run(db, `UPDATE ${kind} SET name = ? WHERE id = ?`, cleanName(name), id)
    refreshSearch(db, AFFECTS[kind], id)
  }))
}

/** Archiving only hides the entry from pickers. Items that use it keep it. */
export function archiveMaster(db: Database, kind: MasterKind, id: number, archived: boolean): void {
  one(db, `SELECT id FROM ${kind} WHERE id = ?`, id)
  run(db, `UPDATE ${kind} SET archived = ? WHERE id = ?`, archived ? 1 : 0, id)
}

export function createParty(db: Database, table: 'customers' | 'suppliers', input: z.input<typeof partyInput>): number {
  const p = partyInput.parse(input)
  return unique('NAME_DUPLICATE', () => run(db,
    `INSERT INTO ${table} (name, phone, address, opening_balance_paisa, note, created_at) VALUES (?,?,?,?,?,?)`,
    p.name, p.phone ?? null, p.address ?? null, p.openingBalancePaisa, p.note ?? null, Date.now()))
}

/** Checks the references and replaces the item's warehouse tags. */
export function setWarehouses(db: Database, itemId: number, warehouseIds: number[]) {
  run(db, 'DELETE FROM item_warehouses WHERE item_id = ?', itemId)
  for (const w of new Set(warehouseIds)) {
    one(db, 'SELECT id FROM warehouses WHERE id = ?', w)
    run(db, 'INSERT INTO item_warehouses (item_id, warehouse_id) VALUES (?,?)', itemId, w)
  }
}

export function createItem(db: Database, input: z.input<typeof itemInput>): number {
  const p = itemInput.parse(input)
  return unique('ITEM_DUPLICATE', () => write(db, () => {
    one(db, 'SELECT id FROM item_names WHERE id = ?', p.nameId)
    one(db, 'SELECT id FROM companies WHERE id = ?', p.companyId)
    const now = Date.now()
    const id = run(db, `INSERT INTO items (name_id, company_id, code, description, reorder_level, search_text, created_at, updated_at)
      VALUES (?,?,?,?,?,'',?,?)`, p.nameId, p.companyId, p.code, p.description ?? null, p.reorderLevel ?? null, now, now)
    setWarehouses(db, id, p.warehouseIds)
    refreshSearch(db, 'id = ?', id)
    if (p.openingQty > 0) move(db, id, p.openingQty, safe(p.openingQty * p.openingUnitCostPaisa), 'opening', 'items', id)
    return id
  }))
}
