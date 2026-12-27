import type { Database } from 'better-sqlite3'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import type { BillDetail, BillFigures, BillPreview, BillRow, KhataRows } from '../../shared/khata'
import type { PartyType } from '../../shared/parties'
import { billFilter, billInput, billSelection, entryRef } from '../../shared/schemas/documents'
import { businessDate } from '../../shared/time'
import { all, nextDocNo, one, run, write } from './db'
import { listUnbilled, selectEntries, selectPayments, selectReturns, SIDE } from './khata'

const total = <T>(rows: T[], value: (r: T) => number) => rows.reduce((t, r) => t + value(r), 0)

/** What a set of rows does to the balance, split the way a bill shows it. */
export function sumRows(rows: KhataRows) {
  const subtotalPaisa = total(rows.entries, (e) => e.totalPaisa)
  const returnsPaisa = total(rows.returns, (r) => r.valuePaisa - r.cashBackPaisa)
  const paidPaisa = total(rows.payments, (p) => (p.advanceBack ? 0 : p.amountPaisa))
  const advanceBackPaisa = total(rows.payments, (p) => (p.advanceBack ? p.amountPaisa : 0))
  return { subtotalPaisa, returnsPaisa, paidPaisa, advanceBackPaisa, effectPaisa: subtotalPaisa - returnsPaisa - paidPaisa + advanceBackPaisa }
}

/** The ticked rows. A return of an unbilled entry always goes wherever its entry goes. */
function choose(db: Database, p: z.output<typeof billSelection>) {
  const unbilled = listUnbilled(db, p.type, p.partyId)
  if (!unbilled.entries.length && !unbilled.returns.length && !unbilled.payments.length)
    throw new DomainError('NOTHING_TO_BILL', 'There is nothing unbilled.')
  const stale = ([[p.entryIds, unbilled.entries], [p.returnIds, unbilled.returns], [p.paymentIds, unbilled.payments]] as const)
    .some(([ids, rows]) => ids.some((id) => !rows.some((r) => r.id === id)))
  if (stale) throw new DomainError('LIST_CHANGED', 'The list has changed. Open the profile again.')

  const entryIds = new Set(p.entryIds), returnIds = new Set(p.returnIds), paymentIds = new Set(p.paymentIds)
  const open = new Set(unbilled.entries.map((e) => e.id))
  const chosen: KhataRows = {
    entries: unbilled.entries.filter((e) => entryIds.has(e.id)),
    returns: unbilled.returns.filter((r) => (open.has(r.entryId) ? entryIds.has(r.entryId) : returnIds.has(r.id))),
    payments: unbilled.payments.filter((x) => paymentIds.has(x.id))
  }
  if (!chosen.entries.length && !chosen.returns.length && !chosen.payments.length)
    throw new DomainError('NOTHING_TO_BILL', 'Nothing is selected.')

  const picked = sumRows(chosen)
  // The bill starts from what was owed before anything that is still unbilled
  const previousPaisa = unbilled.balancePaisa - sumRows(unbilled).effectPaisa
  const totalPaisa = previousPaisa + picked.subtotalPaisa
  const figures: BillFigures = {
    previousPaisa, totalPaisa, subtotalPaisa: picked.subtotalPaisa, returnsPaisa: picked.returnsPaisa,
    paidPaisa: picked.paidPaisa, advanceBackPaisa: picked.advanceBackPaisa,
    remainingPaisa: totalPaisa - picked.returnsPaisa - picked.paidPaisa + picked.advanceBackPaisa
  }
  const keys = chosen.entries.map((e) => [e.itemId, e.qty, e.pricePaisa, e.date].join('|'))
  return { chosen, figures, unbilledEntries: unbilled.entries.length, hasDuplicates: new Set(keys).size < keys.length }
}

/** Worked out from the same code as generating, without writing anything. */
export function previewBill(db: Database, input: z.input<typeof billSelection>): BillPreview {
  const { chosen, figures, unbilledEntries, hasDuplicates } = choose(db, billSelection.parse(input))
  return {
    ...figures, hasDuplicates, unbilledEntries, selectedEntries: chosen.entries.length,
    selectedReturns: chosen.returns.length, selectedPayments: chosen.payments.length
  }
}

export function generateBill(db: Database, input: z.input<typeof billInput>): number {
  const { allowDuplicate, ...p } = billInput.parse(input)
  return write(db, () => {
    const { chosen, figures: f, hasDuplicates } = choose(db, p)
    if (hasDuplicates && !allowDuplicate) throw new DomainError('DUPLICATE_ENTRY', 'Some ticked entries are identical. Generate anyway?')
    const id = run(db, `INSERT INTO ${p.type}_bills (doc_no, ${p.type}_id, business_date, previous_paisa, subtotal_paisa, total_paisa,
      returns_paisa, paid_paisa, advance_back_paisa, remaining_paisa, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      nextDocNo(db, `${p.type}Bill`), p.partyId, businessDate(), f.previousPaisa, f.subtotalPaisa, f.totalPaisa,
      f.returnsPaisa, f.paidPaisa, f.advanceBackPaisa, f.remainingPaisa, Date.now())
    const s = SIDE[p.type]
    const put = (table: string, rowId: number, column = 'id') =>
      run(db, `UPDATE ${table} SET ${p.type}_bill_id = ? WHERE ${column} = ? AND status = 'posted'`, id, rowId)
    for (const e of chosen.entries) put(s.entries, e.id)
    for (const r of chosen.returns) {
      put(s.returns, r.id)
      if (p.type === 'customer') put('payments', r.id, 'sale_return_id')
    }
    for (const x of chosen.payments) put('payments', x.id)
    return id
  })
}

/** Its rows go back to unbilled as they were. The bill is kept as restored, and its number is not used again. */
export function restoreBill(db: Database, input: z.input<typeof entryRef>): void {
  const { type, id } = entryRef.parse(input)
  write(db, () => {
    const { status } = one<{ status: string }>(db, `SELECT status FROM ${type}_bills WHERE id = ?`, id)
    if (status !== 'posted') throw new DomainError('LIST_CHANGED', 'This bill was already restored.')
    for (const table of [SIDE[type].entries, SIDE[type].returns, 'payments'])
      run(db, `UPDATE ${table} SET ${type}_bill_id = NULL WHERE ${type}_bill_id = ?`, id)
    run(db, `UPDATE ${type}_bills SET status = 'restored', restored_at = ? WHERE id = ?`, Date.now(), id)
  })
}

/** Restored bills are left out. Newest first. */
export function listBills(db: Database, input: z.input<typeof billFilter>): BillRow[] {
  const f = billFilter.parse(input)
  const types: PartyType[] = f.type ? [f.type] : ['customer', 'supplier']
  const select = (type: PartyType) => `SELECT '${type}' type, b.id, b.doc_no docNo, b.business_date date, b.${type}_id partyId,
    x.name, b.subtotal_paisa subtotalPaisa, b.remaining_paisa remainingPaisa, b.created_at at
    FROM ${type}_bills b JOIN ${type}s x ON x.id = b.${type}_id WHERE b.status = 'posted' AND b.${type}_id = coalesce(?, b.${type}_id)`
  return all<BillRow>(db, `SELECT type, id, docNo, date, partyId, name, subtotalPaisa, remainingPaisa
    FROM (${types.map(select).join(' UNION ALL ')}) ORDER BY date DESC, at DESC, id DESC`, ...types.map(() => f.partyId ?? null))
}

export function getBill(db: Database, input: z.input<typeof entryRef>): BillDetail {
  const { type, id } = entryRef.parse(input)
  const { restored, ...head } = one<Omit<BillDetail, keyof KhataRows | 'type' | 'restored'> & { restored: number }>(db,
    `SELECT b.id, b.doc_no docNo, b.business_date date, b.${type}_id partyId, x.name, coalesce(x.phone, '') phone,
      b.status = 'restored' restored, b.previous_paisa previousPaisa, b.subtotal_paisa subtotalPaisa, b.total_paisa totalPaisa,
      b.returns_paisa returnsPaisa, b.paid_paisa paidPaisa, b.advance_back_paisa advanceBackPaisa, b.remaining_paisa remainingPaisa
      FROM ${type}_bills b JOIN ${type}s x ON x.id = b.${type}_id WHERE b.id = ?`, id)
  return {
    ...head, type, restored: restored === 1,
    entries: selectEntries(db, type, `e.${type}_bill_id = ?`, id),
    returns: selectReturns(db, type, `r.${type}_bill_id = ?`, id),
    payments: selectPayments(db, type, `p.${type}_bill_id = ?`, id)
  }
}
