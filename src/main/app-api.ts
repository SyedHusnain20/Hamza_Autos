import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { CHANNELS, type Channel } from '../shared/channels'
import { DomainError } from '../shared/errors'
import { inputs, type Outputs, type Reply, type Settings, type Status } from '../shared/ipc'
import { businessDate } from '../shared/time'
import { openDatabase } from './db/connection'
import { migrate } from './db/migrate'
import { changePassword, checkPassword, hasPassword, recover, replaceRecoveryCode, setPassword } from './services/auth'
import { assertBackupFolders, backupTo, checkBackup, listBackups, snapshot } from './services/backup'
import { write } from './services/db'
import { deleteItem, getItem, itemMovements, listItems, updateItem } from './services/items'
import { createItem, createMaster, createParty, listMasters, renameMaster } from './services/masters'
import { profitAndLoss, statement } from './services/ledger'
import { getDashboard, getDay } from './services/daybook'
import { createCategory, createExpense, listCategories, renameCategory, voidExpense } from './services/expenses'
import { createPurchase, getPurchase, listPurchases, voidPurchase } from './services/purchases'
import { createAdjustment, listAdjustments, voidAdjustment } from './services/adjustments'
import { createPurchaseReturn, createSaleReturn, previewSaleReturn, voidPurchaseReturn, voidSaleReturn } from './services/returns'
import { billHtml } from './services/bill'
import { partyBillHtml } from './services/partyBillDoc'
import { addEntry, deleteEntry, deleteKhataPayment, editEntry, editKhataPayment, earlierRecords, listUnbilled } from './services/khata'
import { generateBill, getBill, listBills, previewBill, restoreBill } from './services/partyBills'
import { REPORTS } from '../shared/reports'
import { getReport, reportHtml } from './services/reports'
import { createPayment, partyPayments, voidPayment } from './services/payments'
import { statementHtml } from './services/statement'
import { assertNotWalkIn, getParty, listParties, updateParty } from './services/parties'
import { costLines, createSale, getSale, listSales, voidSale } from './services/sales'
import { getSetting, readSettings, saveSettings, setSetting } from './services/settings'

export interface Dialogs { folder: () => Promise<string | null>; backupFile: () => Promise<string | null> }
/** Printing needs Electron, so it is passed in like the dialogs. */
export interface Printer {
  print: (html: string) => Promise<void>
  pdf: (html: string, name: string) => Promise<string | null>
  png: (html: string) => Promise<void>
}
const unavailable = async (): Promise<never> => { throw new DomainError('PRINT_FAILED', 'Printing is not available') }
type State = Status['state']
type Handlers = { [C in Channel]: (input: z.output<(typeof inputs)[C]>) => Outputs[C] | Promise<Outputs[C]> }

// The lock is enforced here, not only on screen. 'auth.status' is always allowed.
const ALLOWED: Record<State, readonly Channel[]> = {
  setup: ['setup.complete', 'backup.list', 'backup.restore', 'dialog.folder', 'dialog.backupFile'],
  locked: ['auth.unlock', 'auth.recover'],
  unlocked: CHANNELS.filter((c) => !['setup.complete', 'auth.unlock', 'auth.recover'].includes(c))
}

/** Everything the screens can ask for. Has no Electron imports, so tests can run it directly. */
export function createAppApi(dbFile: string, dialogs: Dialogs, onError: (e: unknown) => void = () => {},
  printer: Printer = { print: unavailable, pdf: unavailable, png: unavailable }) {
  const appData = dirname(dbFile)
  const open = () => {
    const db = openDatabase(dbFile)
    try {
      migrate(db)
    } catch (e) {
      db.close()
      throw e
    }
    return db
  }
  let db = open()
  let unlocked = false
  const state = (): State => (!hasPassword(db) ? 'setup' : unlocked ? 'unlocked' : 'locked')
  const folders = (s: Settings) => [s.backupFolder, s.backupFolder2]

  function backupNow() {
    const result = backupTo(db, folders(readSettings(db)))
    if (result.done > 0) setSetting(db, 'last_backup_date', businessDate())
    setSetting(db, 'backup_warning', result.warning)
    return result
  }

  function restore(path: string) {
    checkBackup(path)
    const safetyDir = join(appData, 'safety')
    mkdirSync(safetyDir, { recursive: true })
    const safety = join(safetyDir, `before-restore-${Date.now()}.db`)
    snapshot(db, safety)
    const replace = (source: string) => {
      for (const extra of ['-wal', '-shm']) rmSync(dbFile + extra, { force: true })
      copyFileSync(source, dbFile)
      db = open()
    }
    db.close()
    try {
      replace(path)
    } catch (e) {
      replace(safety)
      throw e
    }
    unlocked = false // the restored data has its own password
  }

  const bill = (id: number) => billHtml(getSale(db, id), readSettings(db))

  const khataBill = (ref: z.output<(typeof inputs)['partyBills.print']>) => {
    const b = getBill(db, ref)
    // A restored bill has no rows left, so it is never printed
    if (b.restored) throw new DomainError('LIST_CHANGED', 'This bill was already restored.')
    return { html: partyBillHtml(b, readSettings(db)), file: `${b.docNo}.pdf` }
  }

  const sheet = ({ type, id, from, to }: z.output<(typeof inputs)['statements.print']>) =>
    statementHtml(type, getParty(db, type, id), statement(db, type, id, from, to), readSettings(db), from, to)

  const handlers: Handlers = {
    'payments.ofParty': ({ type, id }) => partyPayments(db, type, id),
    'payments.create': (p) => ({ id: createPayment(db, p) }),
    'payments.void': (p) => { voidPayment(db, p); return null },
    'statements.print': async (r) => { await printer.print(sheet(r)); return null },
    'statements.pdf': (r) => printer.pdf(sheet(r), `statement-${r.type}-${r.id}.pdf`),
    'statements.png': async (r) => { await printer.png(sheet(r)); return null },
    'auth.status': () => ({
      state: state(), shopName: getSetting(db, 'business_name'),
      lastBackup: getSetting(db, 'last_backup_date'), backupWarning: getSetting(db, 'backup_warning')
    }),
    'auth.unlock': ({ password }) => { checkPassword(db, password); unlocked = true; return null },
    'auth.recover': ({ code, next }) => {
      const recoveryCode = recover(db, code, next)
      unlocked = true
      return { recoveryCode }
    },
    'auth.changePassword': ({ current, next }) => { changePassword(db, current, next); return null },
    'auth.newRecoveryCode': ({ password }) => ({ recoveryCode: replaceRecoveryCode(db, password) }),
    'setup.complete': ({ settings, password }) => {
      assertBackupFolders(folders(settings), appData)
      const recoveryCode = write(db, () => {
        saveSettings(db, settings)
        return setPassword(db, password)
      })
      unlocked = true
      return { recoveryCode }
    },
    'settings.get': () => readSettings(db),
    'settings.save': (s) => {
      // An unplugged USB drive must not stop other settings being saved
      const old = folders(readSettings(db))
      if (folders(s).some((f, i) => f !== old[i])) assertBackupFolders(folders(s), appData)
      saveSettings(db, s)
      return null
    },
    'backup.now': () => ({ warning: backupNow().warning }),
    'backup.list': ({ folder }) => listBackups(folder ? [folder] : folders(readSettings(db))),
    'backup.restore': ({ path }) => { restore(path); return null },
    'dialog.folder': () => dialogs.folder(),
    'dialog.backupFile': () => dialogs.backupFile(),
    'masters.list': ({ kind }) => listMasters(db, kind),
    'masters.create': ({ kind, name }) => ({ id: createMaster(db, kind, name) }),
    'masters.rename': ({ kind, id, name }) => { renameMaster(db, kind, id, name); return null },
    'items.list': (filter) => listItems(db, filter),
    'items.get': ({ id }) => getItem(db, id),
    'items.create': (item) => ({ id: createItem(db, item) }),
    'items.update': (item) => { updateItem(db, item); return null },
    'items.delete': ({ id }) => { deleteItem(db, id); return null },
    'items.movements': ({ id }) => itemMovements(db, id),
    'suppliers.list': () => listParties(db, 'supplier'),
    'suppliers.get': ({ id }) => getParty(db, 'supplier', id),
    'suppliers.create': (p) => ({ id: createParty(db, 'suppliers', p) }),
    'suppliers.update': (p) => { updateParty(db, 'supplier', p); return null },
    'suppliers.statement': ({ id, from, to }) => statement(db, 'supplier', id, from, to),
    'purchases.list': (filter) => listPurchases(db, filter),
    'purchases.get': ({ id }) => getPurchase(db, id),
    'purchases.create': (p) => ({ id: createPurchase(db, p) }),
    'purchases.void': (p) => { voidPurchase(db, p); return null },
    'customers.list': () => listParties(db, 'customer'),
    'customers.get': ({ id }) => getParty(db, 'customer', id),
    'customers.create': (p) => ({ id: createParty(db, 'customers', p) }),
    'customers.update': (p) => { updateParty(db, 'customer', p); return null },
    'customers.statement': ({ id, from, to }) => { assertNotWalkIn(db, 'customer', id); return statement(db, 'customer', id, from, to) },
    'sales.list': (filter) => listSales(db, filter),
    'sales.get': ({ id }) => getSale(db, id),
    'sales.preview': ({ lines }) => costLines(db, lines).map((l) => l.cost),
    'sales.create': (p) => ({ id: createSale(db, p) }),
    'sales.void': (p) => { voidSale(db, p); return null },
    'adjustments.create': (p) => ({ id: createAdjustment(db, p) }),
    'adjustments.list': (filter) => listAdjustments(db, filter),
    'adjustments.void': (p) => { voidAdjustment(db, p); return null },
    'saleReturns.preview': (p) => previewSaleReturn(db, p),
    'saleReturns.create': (p) => ({ id: createSaleReturn(db, p) }),
    'saleReturns.void': (p) => { voidSaleReturn(db, p); return null },
    'purchaseReturns.create': (p) => ({ id: createPurchaseReturn(db, p) }),
    'purchaseReturns.void': (p) => { voidPurchaseReturn(db, p); return null },
    'bills.print': async ({ id }) => { await printer.print(bill(id)); return null },
    'bills.pdf': ({ id }) => printer.pdf(bill(id), `${getSale(db, id).docNo}.pdf`),
    'bills.png': async ({ id }) => { await printer.png(bill(id)); return null },
    'khata.unbilled': ({ type, partyId }) => listUnbilled(db, type, partyId),
    'khata.earlier': ({ type, partyId }) => earlierRecords(db, type, partyId),
    'khata.add': (p) => ({ id: addEntry(db, p) }),
    'khata.edit': (p) => ({ id: editEntry(db, p) }),
    'khata.delete': (p) => { deleteEntry(db, p); return null },
    'khata.editPayment': (p) => ({ id: editKhataPayment(db, p) }),
    'khata.deletePayment': ({ id }) => { deleteKhataPayment(db, id); return null },
    'partyBills.preview': (p) => previewBill(db, p),
    'partyBills.generate': (p) => ({ id: generateBill(db, p) }),
    'partyBills.restore': (p) => { restoreBill(db, p); return null },
    'partyBills.list': (p) => listBills(db, p),
    'partyBills.get': (p) => getBill(db, p),
    'partyBills.print': async (r) => { await printer.print(khataBill(r).html); return null },
    'partyBills.pdf': (r) => { const b = khataBill(r); return printer.pdf(b.html, b.file) },
    'partyBills.png': async (r) => { await printer.png(khataBill(r).html); return null },
    'expenseCategories.list': () => listCategories(db),
    'expenseCategories.create': ({ name }) => ({ id: createCategory(db, name) }),
    'expenseCategories.rename': ({ id, name }) => { renameCategory(db, id, name); return null },
    'expenses.create': (p) => ({ id: createExpense(db, p) }),
    'expenses.void': (p) => { voidExpense(db, p); return null },
    'ledger.day': ({ date }) => getDay(db, date),
    'ledger.profitAndLoss': ({ from, to }) => profitAndLoss(db, from, to),
    'dashboard.get': () => getDashboard(db),
    'reports.get': (r) => getReport(db, r),
    'reports.print': async (r) => {
      await printer.print(reportHtml(db, { ...r, title: REPORTS[r.kind] }, getSetting(db, 'business_name') ?? ''))
      return null
    }
  }

  return {
    async call<C extends Channel>(channel: C, raw?: unknown): Promise<Reply<Outputs[C]>> {
      try {
        if (channel !== 'auth.status' && !ALLOWED[state()].includes(channel)) throw new DomainError('NOT_ALLOWED')
        const input = inputs[channel].parse(raw)
        return { ok: true, data: await (handlers[channel] as (i: unknown) => Outputs[C])(input) }
      } catch (e) {
        if (e instanceof DomainError) return { ok: false, code: e.code, message: e.message }
        if (e instanceof z.ZodError) return { ok: false, code: 'INVALID_INPUT', message: e.issues[0]?.message ?? 'Check the values' }
        onError(e)
        return { ok: false, code: 'UNEXPECTED', message: 'Something went wrong. The details are in the log file.' }
      }
    },
    /** Once a day, and when the app closes. */
    autoBackup(onClose = false) {
      if (!hasPassword(db)) return
      if (!onClose && getSetting(db, 'last_backup_date') === businessDate()) return
      try {
        backupNow()
      } catch (e) {
        onError(e)
      }
    },
    close() {
      this.autoBackup(true)
      db.close()
    }
  }
}
