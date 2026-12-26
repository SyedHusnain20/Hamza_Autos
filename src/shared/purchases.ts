import type { ReturnRow } from './sales'
export interface Statement { opening: number; closing: number; rows: { date: string; docNo: string; amount: number; balance: number; method: string | null }[] }
export interface PurchaseFilter { from?: string | undefined; to?: string | undefined; supplierId?: number | undefined; text: string }
export interface PurchaseRow {
  id: number; docNo: string; date: string; supplier: string; invoiceNo: string
  totalPaisa: number; paidPaisa: number; voided: boolean
}
export interface PurchaseDetail extends PurchaseRow {
  note: string; voidReason: string
  lines: { id: number; label: string; qty: number; unitCostPaisa: number; totalPaisa: number; returnedQty: number }[]
  returns: ReturnRow[]
}
