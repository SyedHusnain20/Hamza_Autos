import type { MovementType } from './movements'

export interface ItemFilter {
  text: string
  warehouseIds: number[]
  nameId?: number | undefined
  companyId?: number | undefined
  stock: 'all' | 'zero' | 'low' | 'missingCost'
  archived: boolean
}
export interface ItemRow {
  id: number; name: string; company: string; code: string; description: string; warehouses: string
  qty: number; avgPaisa: number; valuePaisa: number; reorderLevel: number | null
  archived: boolean; missingCost: boolean; lastSoldPaisa: number | null
}
export interface ItemDetail {
  id: number; nameId: number; name: string; companyId: number; company: string; code: string
  description: string; reorderLevel: number | null; warehouseIds: number[]; qty: number
}
export interface ItemMovement {
  id: number; date: string; type: MovementType; docNo: string
  qty: number; valuePaisa: number; qtyAfter: number; valueAfterPaisa: number
  reason: AdjustmentReason | null
}
export interface Master { id: number; name: string; archived: number; items: number }
export const ADJUSTMENT_REASONS = {
  count_correction: 'Count correction', opening_mistake: 'Opening entry mistake', damaged: 'Damaged', lost: 'Lost', other: 'Other'
} as const
export type AdjustmentReason = keyof typeof ADJUSTMENT_REASONS
export interface AdjustmentFilter {
  from?: string | undefined; to?: string | undefined; reason?: AdjustmentReason | undefined; text: string
}
export interface AdjustmentRow {
  id: number; docNo: string; date: string; itemId: number; name: string; company: string; code: string
  qty: number; valuePaisa: number; reason: AdjustmentReason; note: string; voided: boolean; voidReason: string
}
