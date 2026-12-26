import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import type { ItemDetail, ItemFilter, ItemMovement, ItemRow } from '../../shared/items'
import { itemUpdate } from '../../shared/schemas/documents'
import { businessDate } from '../../shared/time'
import { averageCost } from './costing'
import { all, one, run, sum, write } from './db'
import { refreshSearch, setWarehouses, unique } from './masters'

type Raw = Omit<ItemRow, 'avgPaisa' | 'archived' | 'missingCost'> & { archived: number; missingCost: number }

export function listItems(db: Database, f: ItemFilter): ItemRow[] {
  const where = ['i.archived = ?']
  const args: unknown[] = [f.archived ? 1 : 0]
  // Every typed word must match somewhere, in any order. instr() treats % and _ as ordinary characters.
  for (const word of f.text.toLowerCase().split(/\s+/).filter(Boolean)) {
    where.push('instr(i.search_text, ?) > 0')
    args.push(word)
  }
  if (f.warehouseIds.length) {
    where.push(`EXISTS (SELECT 1 FROM item_warehouses x WHERE x.item_id = i.id AND x.warehouse_id IN (${f.warehouseIds.map(() => '?')}))`)
    args.push(...f.warehouseIds)
  }
  if (f.nameId) { where.push('i.name_id = ?'); args.push(f.nameId) }
  if (f.companyId) { where.push('i.company_id = ?'); args.push(f.companyId) }
  const missing = `EXISTS (SELECT 1 FROM stock_movements m WHERE m.item_id = i.id AND m.movement_type = 'opening' AND m.value_delta_paisa = 0)`
  if (f.stock === 'zero') where.push('i.qty_on_hand = 0')
  if (f.stock === 'low') where.push('i.reorder_level IS NOT NULL AND i.qty_on_hand <= i.reorder_level')
  if (f.stock === 'missingCost') where.push(missing)

  return all<Raw>(db, `SELECT i.id, n.name, c.name company, i.code, coalesce(i.description, '') description,
      i.qty_on_hand qty, i.stock_value_paisa valuePaisa, i.reorder_level reorderLevel, i.archived,
      coalesce((SELECT group_concat(w.name, ', ') FROM item_warehouses iw JOIN warehouses w ON w.id = iw.warehouse_id
        WHERE iw.item_id = i.id), '') warehouses, ${missing} missingCost,
      (SELECT l.unit_price_paisa FROM sale_lines l JOIN sales s ON s.id = l.sale_id
        WHERE l.item_id = i.id AND s.status = 'posted' ORDER BY l.id DESC LIMIT 1) lastSoldPaisa
    FROM items i JOIN item_names n ON n.id = i.name_id JOIN companies c ON c.id = i.company_id
    WHERE ${where.join(' AND ')}
    ORDER BY n.name COLLATE NOCASE, c.name COLLATE NOCASE, i.code`, ...args)
    .map((r) => ({ ...r, archived: r.archived === 1, missingCost: r.missingCost === 1, avgPaisa: averageCost(r.valuePaisa, r.qty) }))
}

export function getItem(db: Database, id: number): ItemDetail {
  const item = one<Omit<ItemDetail, 'warehouseIds'>>(db, `SELECT i.id, i.name_id nameId, n.name, i.company_id companyId, c.name company,
    i.code, coalesce(i.description, '') description, i.reorder_level reorderLevel, i.qty_on_hand qty
    FROM items i JOIN item_names n ON n.id = i.name_id JOIN companies c ON c.id = i.company_id WHERE i.id = ?`, id)
  const warehouseIds = all<{ id: number }>(db, 'SELECT warehouse_id id FROM item_warehouses WHERE item_id = ?', id).map((r) => r.id)
  return { ...item, warehouseIds }
}

/** Quantity and value are not here on purpose: only documents and adjustments change them. */
export function updateItem(db: Database, input: z.input<typeof itemUpdate>): void {
  const p = itemUpdate.parse(input)
  unique('ITEM_DUPLICATE', () => write(db, () => {
    one(db, 'SELECT id FROM items WHERE id = ?', p.id)
    one(db, 'SELECT id FROM item_names WHERE id = ?', p.nameId)
    one(db, 'SELECT id FROM companies WHERE id = ?', p.companyId)
    run(db, 'UPDATE items SET name_id = ?, company_id = ?, code = ?, description = ?, reorder_level = ?, updated_at = ? WHERE id = ?',
      p.nameId, p.companyId, p.code, p.description ?? null, p.reorderLevel ?? null, Date.now(), p.id)
    setWarehouses(db, p.id, p.warehouseIds)
    refreshSearch(db, 'id = ?', p.id)
  }))
}

export function archiveItem(db: Database, id: number, archived: boolean): void {
  write(db, () => {
    const { qty } = one<{ qty: number }>(db, 'SELECT qty_on_hand qty FROM items WHERE id = ?', id)
    // Hiding an item that still has stock would hide money from the owner
    if (archived && qty > 0) throw new DomainError('ITEM_HAS_STOCK')
    run(db, 'UPDATE items SET archived = ?, updated_at = ? WHERE id = ?', archived ? 1 : 0, Date.now(), id)
  })
}

/** Only an item that never had stock can be deleted (D-18). Every document line makes a movement. */
export function deleteItem(db: Database, id: number): void {
  write(db, () => {
    one(db, 'SELECT id FROM items WHERE id = ?', id)
    if (sum(db, 'SELECT count(*) FROM stock_movements WHERE item_id = ?', id) > 0) throw new DomainError('ITEM_IN_USE')
    run(db, 'DELETE FROM items WHERE id = ?', id)
  })
}

const DOCS = ['purchases', 'sales', 'sale_returns', 'purchase_returns', 'stock_adjustments']

/** Newest first, with the running quantity and value after each entry. */
export function itemMovements(db: Database, id: number): ItemMovement[] {
  one(db, 'SELECT id FROM items WHERE id = ?', id)
  const docNo = `CASE m.ref_table ${DOCS.map((t) => `WHEN '${t}' THEN (SELECT doc_no FROM ${t} WHERE id = m.ref_id)`).join(' ')} END`
  return all<Omit<ItemMovement, 'date'> & { at: number }>(db, `SELECT m.id, m.created_at at, m.movement_type type,
      coalesce(${docNo}, '') docNo, m.qty_delta qty, m.value_delta_paisa valuePaisa,
      CASE m.ref_table WHEN 'stock_adjustments' THEN (SELECT reason FROM stock_adjustments WHERE id = m.ref_id) END reason,
      sum(m.qty_delta) OVER (ORDER BY m.id) qtyAfter, sum(m.value_delta_paisa) OVER (ORDER BY m.id) valueAfterPaisa
    FROM stock_movements m WHERE m.item_id = ? ORDER BY m.id DESC`, id)
    .map(({ at, ...m }) => ({ ...m, date: businessDate(at) }))
}
