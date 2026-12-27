import type { PartyType } from './parties'

export type Method = 'cash' | 'bank' | 'wallet'

/** One item sold to a khata customer, or bought from a supplier. */
export interface KhataEntry {
  /** The sale or purchase. */
  id: number
  /** Its only line, which a return needs. */
  lineId: number
  docNo: string; date: string
  itemId: number; label: string; qty: number; pricePaisa: number; totalPaisa: number
  returnedQty: number; note: string
  /** The supplier's own bill number. Empty for customers. */
  supplierBillNo: string
}
export interface KhataReturn {
  id: number; docNo: string; date: string
  /** The sale or purchase the goods came back from. */
  entryId: number
  items: string; qty: number; valuePaisa: number
  /** Cash handed back with the return (customers only). */
  cashBackPaisa: number
}
export interface KhataPayment {
  id: number; docNo: string; date: string; direction: 'in' | 'out'
  amountPaisa: number; method: Method; note: string
  /** Money going back to whoever holds an advance, not a payment. */
  advanceBack: boolean
}
export interface KhataRows { entries: KhataEntry[]; returns: KhataReturn[]; payments: KhataPayment[] }
export interface Unbilled extends KhataRows {
  /** Positive: the customer owes the shop, or the shop owes the supplier. */
  balancePaisa: number
}

export interface EarlierRecord { id: number; docNo: string; date: string; items: string; totalPaisa: number; voided: boolean }

export interface BillFigures {
  previousPaisa: number
  /** The ticked entries. */
  subtotalPaisa: number
  /** Previous plus this bill. */
  totalPaisa: number
  /** Goods returned, less the cash handed back for them. */
  returnsPaisa: number
  paidPaisa: number
  advanceBackPaisa: number
  remainingPaisa: number
}
export interface BillPreview extends BillFigures {
  selectedEntries: number; unbilledEntries: number
  selectedReturns: number; selectedPayments: number
  /** Ticked entries include identical ones: ask before generating. */
  hasDuplicates: boolean
}
export interface BillRow {
  type: PartyType; id: number; docNo: string; date: string
  partyId: number; name: string; subtotalPaisa: number; remainingPaisa: number
}
export interface BillDetail extends BillFigures, KhataRows {
  type: PartyType; id: number; docNo: string; date: string
  partyId: number; name: string; phone: string; restored: boolean
}
