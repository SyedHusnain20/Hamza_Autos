import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { safe } from '../../shared/money'
import { documentVoidInput, saleInput } from '../../shared/schemas/documents'
import type { SaleDetail, SaleFilter, SaleRow } from '../../shared/sales'
import { businessDate } from '../../shared/time'
import { costOfPieces } from './costing'
import { assertEntryDate } from './dates'
import { all, nextDocNo, one, run, sum, write } from './db'
import { partyBalance } from './ledger'
import { assertNotBilled, assertPosted, insertPayment, markVoided, netPaid } from './payments'
import { move, stockOf } from './stock'

/**
 * The cost of each line, taking stock in line order. Saving and the live preview both use this,
 * so the profit on screen is the profit stored. cost is null when there is not enough stock.
 */
export function costLines(db: Database, lines: { itemId: number; qty: number }[]) {
  const left = new Map<number, { q: number; v: number; label: string }>()
  return lines.map((l) => {
    const s = left.get(l.itemId) ?? stockOf(db, l.itemId)
    const cost = l.qty > s.q ? null : costOfPieces(s.v, s.q, l.qty)
    if (cost !== null) left.set(l.itemId, { ...s, q: s.q - l.qty, v: s.v - cost })
    return { label: s.label, onHand: s.q, cost }
  })
}

/** keepCosts: the cost of each line, when an edit must not change it. */
export function createSale(db: Database, input: z.input<typeof saleInput>, keepCosts?: number[]): number {
  const p = saleInput.parse(input)
  return write(db, () => {
    assertEntryDate(db, p.businessDate)
    const customer = one<{ w: number; a: number }>(db, 'SELECT is_walk_in w, archived a FROM customers WHERE id = ?', p.customerId)
    if (customer.a) throw new DomainError('ARCHIVED', 'This customer is archived')
    const subtotal = p.lines.reduce((t, l) => safe(t + safe(l.qty * l.unitPricePaisa)), 0)
    if (p.discountPaisa > subtotal) throw new DomainError('DISCOUNT_TOO_LARGE')
    const total = subtotal - p.discountPaisa
    // A named customer may pay more: the extra reduces the old balance
    if (customer.w === 1 && p.receivedPaisa !== total) throw new DomainError('WALK_IN_MUST_PAY')
    const previous = customer.w === 1 ? 0 : partyBalance(db, 'customer', p.customerId)

    // Worked out inside the transaction, so two lines or two drafts cannot oversell
    const costs = costLines(db, p.lines)
    const id = run(db, `INSERT INTO sales (doc_no, customer_id, business_date, subtotal_paisa, discount_paisa, total_paisa, cogs_paisa,
      note, prev_balance_paisa, paid_paisa, created_at) VALUES (?,?,?,?,?,?,0,?,?,?,?)`, nextDocNo(db, 'sale'), p.customerId,
      p.businessDate, subtotal, p.discountPaisa, total, p.note ?? null, previous, p.receivedPaisa, Date.now())
    let cogs = 0
    p.lines.forEach((l, i) => {
      const { label, onHand, cost: average } = costs[i]!
      if (average === null) throw new DomainError('OUT_OF_STOCK', `Only ${onHand} of ${label} in stock`)
      const cost = keepCosts?.[i] ?? average
      if (one<{ a: number }>(db, 'SELECT archived a FROM items WHERE id = ?', l.itemId).a)
        throw new DomainError('ARCHIVED', `${label} is archived`)
      run(db, `INSERT INTO sale_lines (sale_id, item_id, label_snapshot, qty, unit_price_paisa, line_total_paisa, cogs_paisa)
        VALUES (?,?,?,?,?,?,?)`, id, l.itemId, label, l.qty, l.unitPricePaisa, l.qty * l.unitPricePaisa, cost)
      move(db, l.itemId, -l.qty, -cost, 'sale', 'sales', id)
      cogs = safe(cogs + cost)
    })
    run(db, 'UPDATE sales SET cogs_paisa = ? WHERE id = ?', cogs, id)
    if (p.receivedPaisa > 0) insertPayment(db, { direction: 'in', partyType: 'customer', partyId: p.customerId,
      amountPaisa: p.receivedPaisa, method: p.method, businessDate: p.businessDate, saleId: id })
    return id
  })
}

/** Returns must be voided first. Money received is refunded or kept as advance (D-31). */
export function voidSale(db: Database, input: z.input<typeof documentVoidInput>): void {
  const p = documentVoidInput.parse(input)
  write(db, () => {
    assertPosted(db, 'sales', p.id)
    assertNotBilled(db, 'sales', p.id)
    if (sum(db, `SELECT count(*) FROM sale_returns WHERE sale_id = ? AND status = 'posted'`, p.id)) throw new DomainError('SALE_HAS_RETURNS')
    const sale = one<{ customer: number; w: number; total: number }>(db,
      'SELECT s.customer_id customer, c.is_walk_in w, s.total_paisa total FROM sales s JOIN customers c ON c.id = s.customer_id WHERE s.id = ?', p.id)
    const held = netPaid(db, 'sale_id', p.id)
    if (held > 0 && sale.total > 0) {
      // Walk-in has no khata, so the money can only go back
      if (sale.w === 1 && p.payment === 'keep') throw new DomainError('WALK_IN_NO_PAYMENT')
      const action = sale.w === 1 ? 'refund' : p.payment
      if (action === undefined) throw new DomainError('SALE_HAS_PAYMENT', 'Choose to refund the money or keep it as advance')
      if (action === 'refund') insertPayment(db, { direction: 'out', partyType: 'customer', partyId: sale.customer,
        // Anything paid above the bill went against older dues and stays there
        amountPaisa: Math.min(held, sale.total), method: p.refundMethod, businessDate: p.businessDate ?? businessDate(), saleId: p.id })
    }
    for (const l of all<{ item_id: number; qty: number; cogs_paisa: number }>(db, 'SELECT item_id, qty, cogs_paisa FROM sale_lines WHERE sale_id = ?', p.id))
    {
      move(db, l.item_id, l.qty, l.cogs_paisa, 'sale_void', 'sales', p.id)
      // Stock or money must never sit on a hidden record
      run(db, 'UPDATE items SET archived = 0 WHERE id = ?', l.item_id)
    }
    markVoided(db, 'sales', p.id, p.reason)
    if (partyBalance(db, 'customer', sale.customer) !== 0) run(db, 'UPDATE customers SET archived = 0 WHERE id = ?', sale.customer)
  })
}

/** A sale's profit, less the profit of whatever came back. For queries that name sales "s". */
export const NET_PROFIT = `s.total_paisa - s.cogs_paisa - coalesce((SELECT sum(total_paisa - cogs_paisa)
  FROM sale_returns WHERE sale_id = s.id AND status = 'posted'), 0)`

type Raw = Omit<SaleRow, 'voided'> & { status: string }
const SELECT = `SELECT s.id, s.doc_no docNo, s.business_date date, c.name customer, s.total_paisa totalPaisa,
  ${NET_PROFIT} profitPaisa, (SELECT coalesce(sum(returned_qty), 0) FROM sale_lines WHERE sale_id = s.id) returnedQty, coalesce((SELECT sum(CASE direction WHEN 'in' THEN amount_paisa ELSE -amount_paisa END)
    FROM payments WHERE sale_id = s.id AND status = 'posted'), 0) heldPaisa, s.status`
const FROM = 'FROM sales s JOIN customers c ON c.id = s.customer_id'
const toRow = <T extends Raw>({ status, ...r }: T) => ({ ...r, voided: status === 'voided' })

export function listSales(db: Database, f: SaleFilter): SaleRow[] {
  const where = ['s.business_date BETWEEN ? AND ?']
  const args: unknown[] = [f.from ?? '0000-01-01', f.to ?? '9999-12-31']
  if (f.customerId) { where.push('s.customer_id = ?'); args.push(f.customerId) }
  for (const word of f.text.toLowerCase().split(/\s+/).filter(Boolean)) {
    where.push(`instr(lower(s.doc_no || ' ' || coalesce(s.note, '') || ' ' || c.name || ' ' ||
      (SELECT group_concat(label_snapshot, ' ') FROM sale_lines WHERE sale_id = s.id)), ?) > 0`)
    args.push(word)
  }
  return all<Raw>(db, `${SELECT} ${FROM} WHERE ${where.join(' AND ')} ORDER BY s.business_date DESC, s.id DESC LIMIT 500`, ...args).map(toRow)
}

export function getSale(db: Database, id: number): SaleDetail {
  const head = one<Raw & Omit<SaleDetail, keyof SaleRow | 'lines' | 'walkIn'> & { walkIn: number }>(db,
    `${SELECT}, c.is_walk_in walkIn, coalesce(c.phone, '') phone, s.subtotal_paisa subtotalPaisa, s.discount_paisa discountPaisa,
      s.paid_paisa receivedPaisa, s.prev_balance_paisa previousPaisa, coalesce(s.note, '') note,
      coalesce(s.void_reason, '') voidReason ${FROM} WHERE s.id = ?`, id)
  const lines = all<SaleDetail['lines'][number]>(db, `SELECT id, label_snapshot label, qty, unit_price_paisa unitPricePaisa,
    line_total_paisa totalPaisa, cogs_paisa costPaisa, returned_qty returnedQty, returned_cogs_paisa returnedCostPaisa
    FROM sale_lines WHERE sale_id = ? ORDER BY id`, id)
  const returns = all<Omit<SaleDetail['returns'][number], 'voided'> & { voided: number }>(db, `SELECT r.id, r.doc_no docNo,
    r.business_date date, r.total_paisa totalPaisa, r.status = 'voided' voided, coalesce(r.void_reason, '') voidReason,
    coalesce((SELECT sum(amount_paisa) FROM payments WHERE sale_return_id = r.id), 0) refundPaisa,
    (SELECT group_concat(x.qty || ' × ' || l.label_snapshot, ', ') FROM sale_return_lines x
      JOIN sale_lines l ON l.id = x.sale_line_id WHERE x.sale_return_id = r.id) items
    FROM sale_returns r WHERE r.sale_id = ? ORDER BY r.id`, id).map((r) => ({ ...r, voided: r.voided === 1 }))
  return { ...toRow(head), walkIn: head.walkIn === 1, lines, returns }
}
