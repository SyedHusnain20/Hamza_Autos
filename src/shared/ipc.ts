import { REPORTS, type Report, type ReportKind } from './reports'
import { z } from 'zod'
import type { Channel } from './channels'
import type { ErrorCode } from './errors'
import type { Dashboard, Day, ExpenseCategory, ProfitAndLoss } from './ledger'
import type { BillDetail, BillPreview, BillRow, EarlierRecord, Unbilled } from './khata'
import type { AdjustmentRow, ItemDetail, ItemMovement, ItemRow, Master } from './items'
import type { PartyDetail, PartyPayment, PartyRow } from './parties'
import type { PurchaseDetail, PurchaseRow, Statement } from './purchases'
import type { SaleDetail, SaleRow } from './sales'
import { adjustmentInput, documentVoidInput, expenseInput, itemInput, itemUpdate, masterKind, partyInput, partyUpdate, paymentInput, purchaseInput, voidInput, saleInput, salePreviewInput, saleReturnInput, purchaseReturnInput, adjustmentReason, billFilter, billInput, billSelection, entryInput, entryRef, entryUpdate, khataPaymentUpdate, partyRef } from './schemas/documents'

const password = z.string().min(6, 'Use at least 6 characters').max(100)
const folder = z.string().trim().max(400)
const id = z.int().positive()
const masterName = z.string().trim().min(1, 'Enter a name').max(60)

export const settingsInput = z.strictObject({
  businessName: z.string().trim().min(1, 'Enter the shop name').max(80),
  businessAddress: z.string().trim().max(150),
  businessPhone: z.string().trim().max(30),
  billFooter: z.string().trim().max(150),
  goLiveDate: z.iso.date(),
  backupFolder: folder.min(1, 'Choose a backup folder'),
  backupFolder2: folder
})

const range = z.strictObject({ id, from: z.iso.date().optional(), to: z.iso.date().optional() })
const ordered = (r: { from?: string | undefined; to?: string | undefined }) => !r.from || !r.to || r.from <= r.to
const statementRange = range.refine(ordered, 'The start date is after the end date')
const statementDoc = range.extend({ type: z.enum(['customer', 'supplier']) }).refine(ordered, 'The start date is after the end date')

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const report = z.strictObject({ kind: z.enum(Object.keys(REPORTS) as [ReportKind, ...ReportKind[]]), from: day, to: day })

export const inputs = {
  'payments.ofParty': z.strictObject({ type: z.enum(['customer', 'supplier']), id }),
  'payments.create': paymentInput.omit({ saleId: true, purchaseId: true }),
  'payments.void': voidInput,
  'statements.print': statementDoc,
  'statements.pdf': statementDoc,
  'statements.png': statementDoc,
  'auth.status': z.undefined(),
  'auth.unlock': z.strictObject({ password: z.string().max(100) }),
  'auth.recover': z.strictObject({ code: z.string().max(40), next: password }),
  'auth.changePassword': z.strictObject({ current: z.string().max(100), next: password }),
  'auth.newRecoveryCode': z.strictObject({ password: z.string().max(100) }),
  'setup.complete': z.strictObject({ settings: settingsInput, password }),
  'settings.get': z.undefined(),
  'settings.save': settingsInput,
  'backup.now': z.undefined(),
  'backup.list': z.strictObject({ folder: folder.optional() }),
  'backup.restore': z.strictObject({ path: z.string().min(1).max(600) }),
  'dialog.folder': z.undefined(),
  'dialog.backupFile': z.undefined(),
  'masters.list': z.strictObject({ kind: masterKind }),
  'masters.create': z.strictObject({ kind: masterKind, name: masterName }),
  'masters.rename': z.strictObject({ kind: masterKind, id, name: masterName }),
  'items.list': z.strictObject({
    text: z.string().max(100), warehouseIds: z.array(id).max(500), nameId: id.optional(), companyId: id.optional(),
    stock: z.enum(['all', 'zero', 'low', 'missingCost'])
  }),
  'items.get': z.strictObject({ id }),
  'items.create': itemInput,
  'items.update': itemUpdate,
  'items.delete': z.strictObject({ id }),
  'items.movements': z.strictObject({ id }),
  'suppliers.list': z.undefined(),
  'suppliers.get': z.strictObject({ id }),
  'suppliers.create': partyInput,
  'suppliers.update': partyUpdate,
  'suppliers.statement': statementRange,
  'purchases.list': z.strictObject({ from: z.iso.date().optional(), to: z.iso.date().optional(), supplierId: id.optional(), text: z.string().max(100) }),
  'purchases.get': z.strictObject({ id }),
  'purchases.create': purchaseInput,
  'purchases.void': documentVoidInput,
  'customers.list': z.undefined(),
  'customers.get': z.strictObject({ id }),
  'customers.create': partyInput,
  'customers.update': partyUpdate,
  'customers.statement': statementRange,
  'sales.list': z.strictObject({ from: z.iso.date().optional(), to: z.iso.date().optional(), customerId: id.optional(), text: z.string().max(100) }),
  'sales.get': z.strictObject({ id }),
  'sales.preview': salePreviewInput,
  'sales.create': saleInput,
  'sales.void': documentVoidInput,
  'adjustments.create': adjustmentInput,
  'adjustments.list': z.strictObject({ from: z.iso.date().optional(), to: z.iso.date().optional(), reason: adjustmentReason.optional(), text: z.string().max(100) }),
  'adjustments.void': voidInput,
  'saleReturns.preview': saleReturnInput,
  'saleReturns.create': saleReturnInput,
  'saleReturns.void': voidInput,
  'purchaseReturns.create': purchaseReturnInput,
  'purchaseReturns.void': voidInput,
  'bills.print': z.strictObject({ id }),
  'bills.pdf': z.strictObject({ id }),
  'bills.png': z.strictObject({ id }),
  'khata.unbilled': partyRef,
  'khata.earlier': partyRef,
  'khata.add': entryInput,
  'khata.edit': entryUpdate,
  'khata.delete': entryRef,
  'khata.editPayment': khataPaymentUpdate,
  'khata.deletePayment': z.strictObject({ id }),
  'partyBills.preview': billSelection,
  'partyBills.generate': billInput,
  'partyBills.restore': entryRef,
  'partyBills.list': billFilter,
  'partyBills.get': entryRef,
  'partyBills.print': entryRef,
  'partyBills.pdf': entryRef,
  'partyBills.png': entryRef,
  'expenseCategories.list': z.undefined(),
  'expenseCategories.create': z.strictObject({ name: masterName }),
  'expenseCategories.rename': z.strictObject({ id, name: masterName }),
  'expenses.create': expenseInput,
  'expenses.void': voidInput,
  'ledger.day': z.strictObject({ date: z.iso.date() }),
  'ledger.profitAndLoss': z.strictObject({ from: z.iso.date(), to: z.iso.date() }).refine(ordered, 'The start date is after the end date'),
  'dashboard.get': z.undefined(),
  'reports.get': report,
  'reports.print': report
} satisfies Record<Channel, z.ZodType>

export type Settings = z.infer<typeof settingsInput>
export interface BackupFile { path: string; name: string; folder: string }
export interface Status { state: 'setup' | 'locked' | 'unlocked'; shopName: string; lastBackup: string; backupWarning: string }

export interface Outputs {
  'payments.ofParty': PartyPayment[]
  'payments.create': { id: number }
  'payments.void': null
  'statements.print': null
  'reports.get': Report
  'reports.print': null
  'statements.pdf': string | null
  'statements.png': null
  'auth.status': Status
  'auth.unlock': null
  'auth.recover': { recoveryCode: string }
  'auth.changePassword': null
  'auth.newRecoveryCode': { recoveryCode: string }
  'setup.complete': { recoveryCode: string }
  'settings.get': Settings
  'settings.save': null
  'backup.now': { warning: string }
  'backup.list': BackupFile[]
  'backup.restore': null
  'dialog.folder': string | null
  'dialog.backupFile': string | null
  'masters.list': Master[]
  'masters.create': { id: number }
  'masters.rename': null
  'items.list': ItemRow[]
  'items.get': ItemDetail
  'items.create': { id: number }
  'items.update': null
  'items.delete': null
  'items.movements': ItemMovement[]
  'suppliers.list': PartyRow[]
  'suppliers.get': PartyDetail
  'suppliers.create': { id: number }
  'suppliers.update': null
  'suppliers.statement': Statement
  'purchases.list': PurchaseRow[]
  'purchases.get': PurchaseDetail
  'purchases.create': { id: number }
  'purchases.void': null
  'customers.list': PartyRow[]
  'customers.get': PartyDetail
  'customers.create': { id: number }
  'customers.update': null
  'customers.statement': Statement
  'sales.list': SaleRow[]
  'sales.get': SaleDetail
  'sales.preview': (number | null)[]
  'sales.create': { id: number }
  'sales.void': null
  'adjustments.create': { id: number }
  'adjustments.list': AdjustmentRow[]
  'adjustments.void': null
  'saleReturns.preview': { totalPaisa: number; refundPaisa: number }
  'saleReturns.create': { id: number }
  'saleReturns.void': null
  'purchaseReturns.create': { id: number }
  'purchaseReturns.void': null
  'bills.print': null
  'bills.pdf': string | null
  'bills.png': null
  'khata.unbilled': Unbilled
  'khata.earlier': EarlierRecord[]
  'khata.add': { id: number }
  'khata.edit': { id: number }
  'khata.delete': null
  'khata.editPayment': { id: number }
  'khata.deletePayment': null
  'partyBills.preview': BillPreview
  'partyBills.generate': { id: number }
  'partyBills.restore': null
  'partyBills.list': BillRow[]
  'partyBills.get': BillDetail
  'partyBills.print': null
  'partyBills.pdf': string | null
  'partyBills.png': null
  'expenseCategories.list': ExpenseCategory[]
  'expenseCategories.create': { id: number }
  'expenseCategories.rename': null
  'expenses.create': { id: number }
  'expenses.void': null
  'ledger.day': Day
  'ledger.profitAndLoss': ProfitAndLoss
  'dashboard.get': Dashboard
}

export type Reply<T> = { ok: true; data: T } | { ok: false; code: ErrorCode | 'UNEXPECTED'; message: string }
export type Api = { call: <C extends Channel>(channel: C, input?: z.input<(typeof inputs)[C]>) => Promise<Reply<Outputs[C]>> }
