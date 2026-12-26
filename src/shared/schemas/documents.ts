import { z } from 'zod'

const id = z.int().positive()
const qty = z.int().positive().max(100_000)
const money = z.int().min(0).max(100_000_000_000) // Rs. 1 billion
const date = z.iso.date()
const method = z.enum(['cash', 'bank', 'wallet'])
const note = z.string().trim().max(200).optional()
const reason = z.string().trim().min(1).max(200)

const itemFields = {
  nameId: id, companyId: id,
  code: z.string().trim().min(1, 'Enter the code').max(40),
  description: z.string().trim().max(60).optional(),
  warehouseIds: z.array(id).min(1, 'Choose at least one warehouse'),
  reorderLevel: z.int().min(0).max(100_000).optional()
}
export const itemInput = z.strictObject({
  ...itemFields,
  openingQty: z.int().min(0).max(100_000).default(0),
  openingUnitCostPaisa: money.default(0)
})
export const itemUpdate = z.strictObject({ id, ...itemFields })
export const masterKind = z.enum(['item_names', 'companies', 'warehouses'])
export type MasterKind = z.infer<typeof masterKind>
export const partyInput = z.strictObject({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(150).optional(),
  openingBalancePaisa: z.int().min(-100_000_000_000).max(100_000_000_000).default(0),
  note
})
export const partyUpdate = z.strictObject({ id, ...partyInput.shape })
export const purchaseInput = z.strictObject({
  supplierId: id, businessDate: date, supplierInvoiceNo: z.string().trim().max(40).optional(), note,
  lines: z.array(z.strictObject({ itemId: id, qty, unitCostPaisa: money })).min(1),
  paidPaisa: money.default(0), method: method.default('cash')
})
export const saleInput = z.strictObject({
  customerId: id, businessDate: date, note,
  lines: z.array(z.strictObject({ itemId: id, qty, unitPricePaisa: money })).min(1),
  discountPaisa: money.default(0), receivedPaisa: money.default(0), method: method.default('cash')
})
export const paymentInput = z.strictObject({
  direction: z.enum(['in', 'out']), partyType: z.enum(['customer', 'supplier']), partyId: id,
  amountPaisa: money.min(1), method, businessDate: date,
  saleId: id.optional(), purchaseId: id.optional(), note
})
export const saleReturnInput = z.strictObject({
  saleId: id, businessDate: date, note,
  lines: z.array(z.strictObject({ saleLineId: id, qty })).min(1),
  refundCash: z.boolean().default(false)
})
export const adjustmentInput = z.strictObject({
  itemId: id, qtyDelta: z.int().min(-100_000).max(100_000).refine((n) => n !== 0),
  reason: z.enum(['count_correction', 'damaged', 'lost', 'other', 'opening_mistake']),
  unitCostPaisa: money.optional(), businessDate: date, note
})
export const expenseInput = z.strictObject({
  categoryId: id, amountPaisa: money.min(1), method, businessDate: date, note
})
export const closeDayInput = z.strictObject({ date, countedPaisa: money, note })
/** What the sale screen asks for while a bill is being typed. */
export const salePreviewInput = z.strictObject({ lines: z.array(z.strictObject({ itemId: id, qty })).max(200) })

export const voidInput = z.strictObject({ id, reason })

/** For sales and purchases that have money against them: the user chooses what happens to it. */
export const documentVoidInput = z.strictObject({
  id, reason, payment: z.enum(['refund', 'keep']).optional(), refundMethod: method.default('cash'), businessDate: date.optional()
})
export const purchaseReturnInput = z.strictObject({
  purchaseId: id, businessDate: date, note,
  lines: z.array(z.strictObject({ purchaseLineId: id, qty })).min(1)
})
export const adjustmentReason = adjustmentInput.shape.reason
export const moneyMoveInput = z.strictObject({
  kind: z.enum(['transfer', 'owner_took', 'owner_added']), fromMethod: method.optional(), toMethod: method.optional(),
  amountPaisa: money.min(1), businessDate: date, note
}).refine((m) => (m.kind === 'owner_added') === (m.fromMethod === undefined) && (m.kind === 'owner_took') === (m.toMethod === undefined),
  'Choose where the money comes from and goes to')
  .refine((m) => m.kind !== 'transfer' || m.fromMethod !== m.toMethod, 'Choose two different places')
