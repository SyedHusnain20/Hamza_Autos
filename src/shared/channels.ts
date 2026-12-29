// No imports here: the sandboxed preload bundles this file
export const CHANNELS = [
  'auth.status', 'auth.unlock', 'auth.recover', 'auth.changePassword', 'auth.newRecoveryCode',
  'setup.complete', 'settings.get', 'settings.save',
  'backup.now', 'backup.list', 'backup.restore', 'dialog.folder', 'dialog.backupFile',
  'masters.list', 'masters.create', 'masters.rename',
  'items.list', 'items.get', 'items.create', 'items.update', 'items.delete', 'items.movements',
  'suppliers.list', 'suppliers.get', 'suppliers.create', 'suppliers.update', 'suppliers.statement',
  'purchases.list', 'purchases.get', 'purchases.create', 'purchases.void',
  'customers.list', 'customers.get', 'customers.create', 'customers.update', 'customers.statement',
  'sales.list', 'sales.get', 'sales.preview', 'sales.create', 'sales.void',
  'adjustments.create', 'adjustments.list', 'adjustments.void',
  'saleReturns.preview', 'saleReturns.create', 'saleReturns.void', 'purchaseReturns.create', 'purchaseReturns.void',
  'bills.print', 'bills.pdf', 'bills.png',
  'khata.unbilled', 'khata.earlier', 'khata.add', 'khata.edit', 'khata.delete', 'khata.editPayment', 'khata.deletePayment',
  'partyBills.preview', 'partyBills.generate', 'partyBills.restore', 'partyBills.list', 'partyBills.get', 'partyBills.print', 'partyBills.pdf', 'partyBills.png',
  'payments.ofParty', 'payments.create', 'payments.void', 'statements.print', 'statements.pdf', 'statements.png',
  'expenseCategories.list', 'expenseCategories.create', 'expenseCategories.rename',
  'expenses.create', 'expenses.void',
  'ledger.day', 'ledger.profitAndLoss', 'dashboard.get', 'reports.get', 'reports.print'
] as const
export type Channel = (typeof CHANNELS)[number]
