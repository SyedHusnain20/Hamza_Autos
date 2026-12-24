import { openDatabase } from '../../src/main/db/connection'
import { migrate } from '../../src/main/db/migrate'
import { createItem, createMaster, createParty } from '../../src/main/services/masters'

export const rs = (n: number) => n * 100
export const D = '2026-12-24'
export const WALK_IN = 1

export function shop() {
  const db = openDatabase(':memory:')
  migrate(db)
  const nameId = createMaster(db, 'item_names', 'Bearing')
  const companyId = createMaster(db, 'companies', 'NSK')
  const warehouse = createMaster(db, 'warehouses', 'Shop')
  const item = (code: string, openingQty = 0, openingUnitCostPaisa = 0) =>
    createItem(db, { nameId, companyId, code, warehouseIds: [warehouse], openingQty, openingUnitCostPaisa })
  const customer = createParty(db, 'customers', { name: 'Ali' })
  const supplier = createParty(db, 'suppliers', { name: 'Karachi Traders' })
  const stock = (id: number) => db.prepare('SELECT qty_on_hand q, stock_value_paisa v FROM items WHERE id = ?').get(id) as { q: number; v: number }
  return { db, item, customer, supplier, stock, nameId, companyId, warehouse }
}
