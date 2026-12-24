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
}
export interface Master { id: number; name: string; archived: number; items: number }
