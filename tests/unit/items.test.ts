import { describe, expect, test } from 'vitest'
import { deleteItem, getItem, itemMovements, listItems, updateItem } from '../../src/main/services/items'
import { createItem, createMaster, listMasters, renameMaster } from '../../src/main/services/masters'
import { verifyData } from '../../src/main/services/verify'
import type { ItemFilter } from '../../src/shared/items'
import { rs, shop } from '../helpers/shop'

const all: ItemFilter = { text: '', warehouseIds: [], stock: 'all' }
const find = (s: ReturnType<typeof shop>, part: Partial<ItemFilter>) => listItems(s.db, { ...all, ...part }).map((r) => r.code)

describe('items', () => {
  test('search needs every word, in any order, across all fields', () => {
    const s = shop()
    createItem(s.db, { nameId: s.nameId, companyId: s.companyId, code: '10-B80', description: 'Corolla GLI front', warehouseIds: [s.warehouse] })
    s.item('48x48')
    expect(find(s, { text: 'gli NSK bear' })).toEqual(['10-B80'])
    expect(find(s, { text: 'shop 48X' })).toEqual(['48x48'])
    expect(find(s, { text: 'bearing toyota' })).toEqual([])
    expect(find(s, { text: '%' })).toEqual([])
  })

  test('duplicate name, company and code is refused whatever the case; another company may reuse the code', () => {
    const s = shop()
    s.item('10-B80')
    expect(() => s.item('10-b80')).toThrow('ITEM_DUPLICATE')
    const skf = createMaster(s.db, 'companies', 'SKF')
    expect(() => createItem(s.db, { nameId: s.nameId, companyId: skf, code: '10-B80', warehouseIds: [s.warehouse] })).not.toThrow()
  })

  test('renaming a name, company or warehouse updates search', () => {
    const s = shop()
    s.item('A')
    renameMaster(s.db, 'item_names', s.nameId, 'Bush')
    renameMaster(s.db, 'companies', s.companyId, 'Koyo')
    renameMaster(s.db, 'warehouses', s.warehouse, 'Godown')
    expect(find(s, { text: 'bush koyo godown' })).toEqual(['A'])
    expect(find(s, { text: 'nsk' })).toEqual([])
    expect(() => createMaster(s.db, 'companies', ' KOYO ')).toThrow('NAME_DUPLICATE')
  })

  test('editing changes details and warehouses but never stock', () => {
    const s = shop()
    const id = s.item('A', 4, rs(100))
    const godown = createMaster(s.db, 'warehouses', 'Godown')
    const item = { id, nameId: s.nameId, companyId: s.companyId, code: 'B', warehouseIds: [godown] }
    updateItem(s.db, item)
    expect(getItem(s.db, id)).toMatchObject({ code: 'B', warehouseIds: [godown], qty: 4 })
    expect(find(s, { text: 'godown b', warehouseIds: [godown] })).toEqual(['B'])
    expect(() => updateItem(s.db, { ...item, warehouseIds: [] })).toThrow()
    expect(s.stock(id)).toEqual({ q: 4, v: rs(400) })
  })

  test('filters: zero, low and missing cost', () => {
    const s = shop()
    s.item('empty')
    s.item('free', 2)
    createItem(s.db, { nameId: s.nameId, companyId: s.companyId, code: 'low', warehouseIds: [s.warehouse], reorderLevel: 5, openingQty: 5, openingUnitCostPaisa: 100 })
    expect(find(s, { stock: 'zero' })).toEqual(['empty'])
    expect(find(s, { stock: 'low' })).toEqual(['low'])
    expect(find(s, { stock: 'missingCost' })).toEqual(['free'])
  })

  test('delete rules, history, and items hidden before archiving was removed', () => {
    const s = shop()
    const stocked = s.item('stocked', 3, rs(50))
    const empty = s.item('empty')
    expect(() => deleteItem(s.db, stocked)).toThrow('ITEM_IN_USE')
    for (const table of ['items', 'item_names', 'companies', 'warehouses']) s.db.prepare(`UPDATE ${table} SET archived = 1`).run()
    expect(find(s, {})).toEqual(['empty', 'stocked'])
    expect(listMasters(s.db, 'warehouses')).toMatchObject([{ items: 2 }])
    deleteItem(s.db, empty)
    expect(find(s, {})).toEqual(['stocked'])
    expect(itemMovements(s.db, stocked)).toMatchObject([{ type: 'opening', qty: 3, qtyAfter: 3, valueAfterPaisa: rs(150) }])
    expect(verifyData(s.db)).toEqual([])
  })

  test('search on 5,000 items takes under 100 ms', () => {
    const s = shop()
    s.db.transaction(() => { for (let i = 0; i < 5000; i++) s.item(`P-${i}`, 1, 100) })()
    listItems(s.db, all)
    for (const text of ['', 'bearing nsk', 'p-4999']) {
      const start = performance.now()
      const rows = listItems(s.db, { ...all, text })
      const ms = performance.now() - start
      console.log(`search "${text}": ${rows.length} rows in ${ms.toFixed(1)} ms`)
      expect(ms).toBeLessThan(100)
    }
  }, 60_000)
})
