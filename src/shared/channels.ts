// No imports here: the sandboxed preload bundles this file
export const CHANNELS = [
  'auth.status', 'auth.unlock', 'auth.recover', 'auth.changePassword', 'auth.newRecoveryCode',
  'setup.complete', 'settings.get', 'settings.save',
  'backup.now', 'backup.list', 'backup.restore', 'dialog.folder', 'dialog.backupFile',
  'masters.list', 'masters.create', 'masters.rename', 'masters.archive',
  'items.list', 'items.get', 'items.create', 'items.update', 'items.archive', 'items.delete', 'items.movements',
  'suppliers.list', 'suppliers.get', 'suppliers.create', 'suppliers.update', 'suppliers.archive', 'suppliers.statement',
  'purchases.list', 'purchases.get', 'purchases.create', 'purchases.void'
] as const
export type Channel = (typeof CHANNELS)[number]
