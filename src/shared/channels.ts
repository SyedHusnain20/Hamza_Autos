// No imports here: the sandboxed preload bundles this file
export const CHANNELS = [
  'auth.status', 'auth.unlock', 'auth.recover', 'auth.changePassword', 'auth.newRecoveryCode',
  'setup.complete', 'settings.get', 'settings.save',
  'backup.now', 'backup.list', 'backup.restore', 'dialog.folder', 'dialog.backupFile'
] as const
export type Channel = (typeof CHANNELS)[number]
