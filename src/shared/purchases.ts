export interface SupplierRow { id: number; name: string; phone: string; balancePaisa: number; archived: boolean }
export interface SupplierDetail {
  id: number; name: string; phone: string; address: string; note: string
  openingBalancePaisa: number; balancePaisa: number; archived: boolean
}
export interface Statement { opening: number; closing: number; rows: { date: string; docNo: string; amount: number; balance: number }[] }
export interface PurchaseFilter { from?: string | undefined; to?: string | undefined; supplierId?: number | undefined; text: string }
export interface PurchaseRow {
  id: number; docNo: string; date: string; supplier: string; invoiceNo: string
  totalPaisa: number; paidPaisa: number; voided: boolean
}
export interface PurchaseDetail extends PurchaseRow {
  note: string; voidReason: string
  lines: { id: number; label: string; qty: number; unitCostPaisa: number; totalPaisa: number }[]
}
