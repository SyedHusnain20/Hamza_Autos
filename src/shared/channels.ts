// No imports here: the sandboxed preload bundles this file
export const CHANNELS = [
  'auth.status', 'auth.unlock', 'auth.recover', 'auth.changePassword', 'auth.newRecoveryCode',
  'setup.complete', 'settings.get', 'settings.save',
  'backup.now', 'backup.list', 'backup.restore', 'dialog.folder', 'dialog.backupFile',
  'masters.list', 'masters.create', 'masters.rename', 'masters.archive',
  'items.list', 'items.get', 'items.create', 'items.update', 'items.archive', 'items.delete', 'items.movements',
  'suppliers.list', 'suppliers.get', 'suppliers.create', 'suppliers.update', 'suppliers.archive', 'suppliers.statement',
  'purchases.list', 'purchases.get', 'purchases.create', 'purchases.void',
  'customers.list', 'customers.get', 'customers.create', 'customers.update', 'customers.archive', 'customers.statement',
  'sales.list', 'sales.get', 'sales.preview', 'sales.create', 'sales.void',
  'adjustments.create', 'adjustments.list', 'adjustments.void',
  'saleReturns.preview', 'saleReturns.create', 'saleReturns.void', 'purchaseReturns.create', 'purchaseReturns.void',
  'bills.print', 'bills.pdf', 'bills.png',
  'khata.unbilled', 'khata.add', 'khata.edit', 'khata.delete', 'khata.editPayment', 'khata.deletePayment',
  'partyBills.preview', 'partyBills.generate', 'partyBills.restore', 'partyBills.list', 'partyBills.get',
  'payments.ofParty', 'payments.create', 'payments.void', 'statements.print', 'statements.pdf', 'statements.png',
  'expenseCategories.list', 'expenseCategories.create', 'expenseCategories.rename',
  'expenses.create', 'expenses.void',
  'ledger.day', 'ledger.profitAndLoss', 'dashboard.get'
] as const
export type Channel = (typeof CHANNELS)[number]
