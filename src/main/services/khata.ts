import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import type { EarlierRecord, KhataEntry, KhataPayment, KhataReturn, Unbilled } from '../../shared/khata'
import type { PartyType } from '../../shared/parties'
import { entryInput, entryRef, entryUpdate, khataPaymentUpdate } from '../../shared/schemas/documents'
import { all, one, run, sum, write } from './db'
import { partyBalance } from './ledger'
import { assertNotWalkIn } from './parties'
import { assertNotBilled, assertPosted, createPayment, voidPayment } from './payments'
import { createPurchase, voidPurchase } from './purchases'
import { createSale, voidSale } from './sales'
import { stockOf } from './stock'

/** Customers and suppliers work the same way, mirrored. These are the only differences in names. */
export const SIDE = {
  customer: {
    entries: 'sales', lines: 'sale_lines', key: 'sale_id', price: 'unit_price_paisa', billNo: "''",
    returns: 'sale_returns', returnLines: 'sale_return_lines', returnKey: 'sale_return_id', lineKey: 'sale_line_id',
    cashBack: `coalesce((SELECT sum(amount_paisa) FROM payments WHERE sale_return_id = r.id AND status = 'posted'), 0)`,
    /** The direction of an ordinary payment. The other one gives an advance back. */
    pays: 'in'
  },
  supplier: {
    entries: 'purchases', lines: 'purchase_lines', key: 'purchase_id', price: 'unit_cost_paisa', billNo: "coalesce(e.supplier_invoice_no, '')",
    returns: 'purchase_returns', returnLines: 'purchase_return_lines', returnKey: 'purchase_return_id', lineKey: 'purchase_line_id',
    cashBack: '0', pays: 'out'
  }
} as const

export const UNBILLED_REASON = { deleted: 'Deleted before billing', changed: 'Changed before billing' }

/** Entries matching a WHERE on the sale or purchase (e) and its line (l), oldest first. */
export function selectEntries(db: Database, type: PartyType, where: string, ...args: unknown[]) {
  const s = SIDE[type]
  return all<KhataEntry>(db, `SELECT e.id, l.id lineId, e.doc_no docNo, e.business_date date, l.item_id itemId,
    l.label_snapshot label, l.qty, l.${s.price} pricePaisa, l.line_total_paisa totalPaisa, l.returned_qty returnedQty,
    coalesce(e.note, '') note, ${s.billNo} supplierBillNo
    FROM ${s.entries} e JOIN ${s.lines} l ON l.${s.key} = e.id WHERE ${where} ORDER BY e.business_date, e.id`, ...args)
}

export function selectReturns(db: Database, type: PartyType, where: string, ...args: unknown[]) {
  const s = SIDE[type]
  return all<KhataReturn>(db, `SELECT r.id, r.doc_no docNo, r.business_date date, r.${s.key} entryId,
    (SELECT group_concat(l.label_snapshot, ', ') FROM ${s.returnLines} x JOIN ${s.lines} l ON l.id = x.${s.lineKey}
      WHERE x.${s.returnKey} = r.id) items,
    (SELECT sum(qty) FROM ${s.returnLines} WHERE ${s.returnKey} = r.id) qty,
    r.total_paisa valuePaisa, ${s.cashBack} cashBackPaisa
    FROM ${s.returns} r JOIN ${s.entries} e ON e.id = r.${s.key} WHERE ${where} ORDER BY r.business_date, r.id`, ...args)
}

/** Payments, without the cash handed back with a return: that travels with its return. */
export function selectPayments(db: Database, type: PartyType, where: string, ...args: unknown[]) {
  return all<Omit<KhataPayment, 'advanceBack'>>(db, `SELECT p.id, p.doc_no docNo, p.business_date date, p.direction,
    p.amount_paisa amountPaisa, p.method, coalesce(p.note, '') note
    FROM payments p WHERE p.sale_return_id IS NULL AND ${where} ORDER BY p.business_date, p.id`, ...args)
    .map((r) => ({ ...r, advanceBack: r.direction !== SIDE[type].pays }))
}

export function listUnbilled(db: Database, type: PartyType, partyId: number): Unbilled {
  assertNotWalkIn(db, type, partyId)
  const open = (row: string) => `${row}.on_khata = 1 AND ${row}.status = 'posted' AND ${row}.${type}_bill_id IS NULL`
  return {
    entries: selectEntries(db, type, `e.${type}_id = ? AND ${open('e')}`, partyId),
    returns: selectReturns(db, type, `e.${type}_id = ? AND ${open('r')}`, partyId),
    payments: selectPayments(db, type, `p.${type}_id = ? AND ${open('p')}`, partyId),
    balancePaisa: partyBalance(db, type, partyId)
  }
}

/** Sales or purchases of this party that were never khata entries: made before bills, or on the old pages. */
export function earlierRecords(db: Database, type: PartyType, partyId: number): EarlierRecord[] {
  assertNotWalkIn(db, type, partyId)
  const s = SIDE[type]
  return all<Omit<EarlierRecord, 'voided'> & { voided: number }>(db, `SELECT e.id, e.doc_no docNo, e.business_date date,
    (SELECT group_concat(qty || ' × ' || label_snapshot, ', ') FROM ${s.lines} WHERE ${s.key} = e.id) items,
    e.total_paisa totalPaisa, e.status = 'voided' voided
    FROM ${s.entries} e WHERE e.${type}_id = ? AND e.on_khata = 0 ORDER BY e.business_date DESC, e.id DESC`, partyId)
    .map((r) => ({ ...r, voided: r.voided === 1 }))
}

type Entry = z.output<typeof entryInput>
interface Key { itemId: number; qty: number; pricePaisa: number; businessDate: string }

/** "This looks already added": same party, item, quantity, price and date, billed or not. */
function assertNotDuplicate(db: Database, type: PartyType, partyId: number, k: Key, except = 0) {
  const s = SIDE[type]
  const found = sum(db, `SELECT count(*) FROM ${s.entries} e JOIN ${s.lines} l ON l.${s.key} = e.id
    WHERE e.${type}_id = ? AND e.on_khata = 1 AND e.status = 'posted' AND e.id <> ?
      AND l.item_id = ? AND l.qty = ? AND l.${s.price} = ? AND e.business_date = ?`,
    partyId, except, k.itemId, k.qty, k.pricePaisa, k.businessDate)
  if (found) throw new DomainError('DUPLICATE_ENTRY', 'This looks already added. Add it again?')
}

/** An entry is a one-line sale or purchase with no discount and nothing paid with it. */
function post(db: Database, p: Entry, keepCost?: number) {
  const { type, partyId, itemId, qty, pricePaisa, businessDate, note } = p
  const id = type === 'customer'
    ? createSale(db, { customerId: partyId, businessDate, note, lines: [{ itemId, qty, unitPricePaisa: pricePaisa }] },
      keepCost === undefined ? undefined : [keepCost])
    : createPurchase(db, { supplierId: partyId, businessDate, note, supplierInvoiceNo: p.supplierBillNo, lines: [{ itemId, qty, unitCostPaisa: pricePaisa }] })
  run(db, `UPDATE ${SIDE[type].entries} SET on_khata = 1 WHERE id = ?`, id)
  return id
}

export function addEntry(db: Database, input: z.input<typeof entryInput>): number {
  const p = entryInput.parse(input)
  return write(db, () => {
    assertNotWalkIn(db, p.type, p.partyId)
    if (!p.allowDuplicate) assertNotDuplicate(db, p.type, p.partyId, p)
    return post(db, p)
  })
}

/** Only an unbilled entry can be edited or deleted here. */
function unbilledEntry(db: Database, type: PartyType, id: number) {
  const s = SIDE[type]
  assertPosted(db, s.entries, id)
  assertNotBilled(db, s.entries, id)
  const e = one<{ partyId: number; khata: number; itemId: number; qty: number; price: number; date: string; note: string | null }>(db,
    `SELECT e.${type}_id partyId, e.on_khata khata, l.item_id itemId, l.qty, l.${s.price} price, e.business_date date, e.note
     FROM ${s.entries} e JOIN ${s.lines} l ON l.${s.key} = e.id WHERE e.id = ?`, id)
  if (!e.khata) throw new DomainError('NOT_FOUND', 'This is an earlier record. Open it to return or void it.')
  if (sum(db, `SELECT count(*) FROM ${s.returns} WHERE ${s.key} = ? AND status = 'posted'`, id))
    throw new DomainError('ENTRY_HAS_RETURNS', 'This entry has a return. Void the return first.')
  return e
}

/** Where a purchase stands in the queue of stock: its first stock movement, or the one it replaced. */
const POSITION = (purchase: string) => `coalesce(${purchase}.lot_position, (SELECT min(m.id) FROM stock_movements m
  WHERE m.item_id = l.item_id AND m.ref_table = 'purchases' AND m.ref_id = ${purchase}.id AND m.movement_type = 'purchase'))`

/**
 * How many pieces of a purchase entry are still on the shelf, taking it that the oldest stock sells first:
 * pieces bought after it are counted as unsold before any of its own.
 */
function unsoldPieces(db: Database, id: number) {
  const line = one<{ itemId: number; qty: number; position: number }>(db, `SELECT l.item_id itemId, l.qty, ${POSITION('p')} position
    FROM purchases p JOIN purchase_lines l ON l.purchase_id = p.id WHERE p.id = ?`, id)
  const boughtLater = sum(db, `SELECT sum(l.qty - l.returned_qty) FROM purchases p JOIN purchase_lines l ON l.purchase_id = p.id
    WHERE p.status = 'posted' AND p.id <> ? AND l.item_id = ? AND ${POSITION('p')} > ?`, id, line.itemId, line.position)
  return { position: line.position, unsold: Math.max(0, Math.min(line.qty, stockOf(db, line.itemId).q - boughtLater)) }
}

/** Voids the old entry and saves the new one in one transaction. Returns the new id. */
export function editEntry(db: Database, input: z.input<typeof entryUpdate>): number {
  const { id, ...p } = entryUpdate.parse(input)
  return write(db, () => {
    const old = unbilledEntry(db, p.type, id)
    const changed = old.itemId !== p.itemId || old.qty !== p.qty || old.price !== p.pricePaisa || old.date !== p.businessDate
    if (changed && !p.allowDuplicate) assertNotDuplicate(db, p.type, old.partyId, p, id)
    const next: Entry = {
      ...p, partyId: old.partyId, note: p.note ?? old.note ?? undefined,
      supplierBillNo: p.supplierBillNo ?? (p.type === 'supplier'
        ? one<{ n: string | null }>(db, 'SELECT supplier_invoice_no n FROM purchases WHERE id = ?', id).n ?? undefined : undefined)
    }
    const reason = UNBILLED_REASON.changed
    const sameItem = old.itemId === p.itemId

    if (p.type === 'customer') {
      // Same item and quantity: the pieces are the same ones, so their cost stays
      const keep = sameItem && old.qty === p.qty
        ? one<{ c: number }>(db, 'SELECT cogs_paisa c FROM sale_lines WHERE sale_id = ?', id).c : undefined
      voidSale(db, { id, reason })
      return post(db, next, keep)
    }

    // Said here, in the shop's numbers: after the new purchase goes in, the stock count would mislead
    const stock = stockOf(db, p.itemId)
    if (sameItem && stock.q - old.qty + p.qty < 0) throw new DomainError('VOID_WOULD_GO_NEGATIVE',
      `Only ${stock.q} of ${stock.label} are left in stock, so this quantity cannot be less than ${old.qty - stock.q}.`)

    // The new purchase goes in first: the other order fails once some pieces are sold
    const lot = unsoldPieces(db, id)
    const stood = one<{ v: number | null }>(db, 'SELECT stock_paisa v FROM purchases WHERE id = ?', id).v ?? old.qty * old.price
    const newId = post(db, next)
    // A new price reaches only the unsold pieces: the old entry's sold ones are taken out at the price that goes in
    const removed = old.price * lot.unsold + p.pricePaisa * (old.qty - lot.unsold)
    if (sameItem) run(db, 'UPDATE purchases SET lot_position = ?, stock_paisa = ? WHERE id = ?',
      lot.position, Math.max(0, safe(stood + p.qty * p.pricePaisa - removed)), newId)
    voidPurchase(db, { id, reason }, sameItem ? removed : undefined)
    return newId
  })
}

export function deleteEntry(db: Database, input: z.input<typeof entryRef>): void {
  const { type, id } = entryRef.parse(input)
  write(db, () => {
    unbilledEntry(db, type, id)
    const reason = UNBILLED_REASON.deleted
    if (type === 'customer') voidSale(db, { id, reason })
    else voidPurchase(db, { id, reason })
  })
}

/** Only a payment made on the profile and not yet billed. */
function unbilledPayment(db: Database, id: number) {
  assertPosted(db, 'payments', id)
  const p = one<{ c: number | null; s: number | null; direction: 'in' | 'out'; khata: number; ret: number | null; note: string | null }>(db,
    'SELECT customer_id c, supplier_id s, direction, on_khata khata, sale_return_id ret, note FROM payments WHERE id = ?', id)
  if (p.ret !== null) throw new DomainError('REFUND_OF_RETURN', 'This refund belongs to a sale return. Void the return instead.')
  assertNotBilled(db, 'payments', id)
  if (!p.khata) throw new DomainError('NOT_FOUND', 'This is an earlier payment. Delete it with a reason instead.')
  return { ...p, partyType: p.c !== null ? 'customer' as const : 'supplier' as const, partyId: (p.c ?? p.s)! }
}

export function editKhataPayment(db: Database, input: z.input<typeof khataPaymentUpdate>): number {
  const p = khataPaymentUpdate.parse(input)
  return write(db, () => {
    const old = unbilledPayment(db, p.id)
    voidPayment(db, { id: p.id, reason: UNBILLED_REASON.changed })
    return createPayment(db, {
      direction: old.direction, partyType: old.partyType, partyId: old.partyId,
      amountPaisa: p.amountPaisa, method: p.method, businessDate: p.businessDate, note: p.note ?? old.note ?? undefined
    })
  })
}

export function deleteKhataPayment(db: Database, id: number): void {
  write(db, () => {
    unbilledPayment(db, id)
    voidPayment(db, { id, reason: UNBILLED_REASON.deleted })
  })
}
