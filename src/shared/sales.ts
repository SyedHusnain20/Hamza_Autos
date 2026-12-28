export interface SaleFilter { from?: string | undefined; to?: string | undefined; customerId?: number | undefined; text: string }
export interface SaleRow {
  id: number; docNo: string; date: string; customer: string; totalPaisa: number
  /** "2 × Bearing - NSK - 6204, …" */
  items: string
  /** Money held against this bill now: received less refunded. */
  heldPaisa: number
  /** Net of returns. */
  profitPaisa: number; returnedQty: number; voided: boolean
}
export interface ReturnRow {
  id: number; docNo: string; date: string; totalPaisa: number; items: string; voided: boolean; voidReason: string
}
export interface SaleDetail extends SaleRow {
  walkIn: boolean; phone: string; subtotalPaisa: number; discountPaisa: number
  /** As printed on the day of the sale. */
  receivedPaisa: number; previousPaisa: number
  note: string; voidReason: string
  lines: {
    id: number; label: string; qty: number; unitPricePaisa: number; totalPaisa: number; costPaisa: number
    returnedQty: number; returnedCostPaisa: number
  }[]
  returns: (ReturnRow & { refundPaisa: number })[]
}
