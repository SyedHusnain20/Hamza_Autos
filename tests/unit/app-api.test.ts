import { expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAppApi } from '../../src/main/app-api'
import { filesToDelete } from '../../src/main/services/backup'
import { businessDate } from '../../src/shared/time'

const dir = () => mkdtempSync(join(tmpdir(), 'apk-'))
const dialogs = { folder: async () => null, backupFile: async () => null }

function setup() {
  const data = dir(), usb = dir()
  const file = join(data, 'khata.db')
  const settings = { businessName: 'Hamza Autos', businessAddress: '', businessPhone: '', billFooter: '', goLiveDate: '2026-12-24',
    openingCash: { cash: 100, bank: 0, wallet: 0 }, backupFolder: usb, backupFolder2: '' }
  return { data, usb, file, settings, api: createAppApi(file, dialogs) }
}
const ok = { ok: true }
const fail = (code: string) => ({ ok: false, code })

test('setup, lock on relaunch, wrong password, recovery', async () => {
  const s = setup()
  expect(await s.api.call('settings.get')).toMatchObject(fail('NOT_ALLOWED'))
  const done = await s.api.call('setup.complete', { settings: s.settings, password: 'secret1' })
  if (!done.ok) throw new Error(done.message)
  s.api.close()

  const api = createAppApi(s.file, dialogs)
  expect(await api.call('auth.status')).toMatchObject({ data: { state: 'locked' } })
  for (const channel of ['settings.get', 'backup.now', 'backup.list', 'backup.restore'] as const)
    expect(await api.call(channel)).toMatchObject(fail('NOT_ALLOWED'))
  expect(await api.call('auth.unlock', { password: 'nope' })).toMatchObject(fail('WRONG_PASSWORD'))
  expect(await api.call('auth.recover', { code: 'AAAA', next: 'secret2' })).toMatchObject(fail('WRONG_RECOVERY_CODE'))
  const typed = done.data.recoveryCode.toLowerCase().replaceAll('-', ' ')
  expect(await api.call('auth.recover', { code: typed, next: 'secret2' })).toMatchObject(ok)
  expect(await api.call('auth.changePassword', { current: 'secret1', next: 'secret3' })).toMatchObject(fail('WRONG_PASSWORD'))
  expect(await api.call('auth.changePassword', { current: 'secret2', next: 'secret3' })).toMatchObject(ok)
  api.close()
  // The old recovery code no longer works
  const again = createAppApi(s.file, dialogs)
  expect(await again.call('auth.recover', { code: done.data.recoveryCode, next: 'secret4' })).toMatchObject(fail('WRONG_RECOVERY_CODE'))
  again.close()
})

test('backup and restore bring back the earlier data', async () => {
  const s = setup()
  await s.api.call('setup.complete', { settings: s.settings, password: 'secret1' })
  expect(await s.api.call('backup.now')).toMatchObject({ data: { warning: '' } })
  const backup = join(s.usb, `khata-${businessDate()}.db`)
  // Keep the copy outside the folder, so today's later backup cannot overwrite it
  const kept = join(dir(), 'kept.db')
  const { copyFileSync } = await import('node:fs')
  copyFileSync(backup, kept)
  await s.api.call('settings.save', { ...s.settings, businessName: 'Changed' })
  expect(await s.api.call('backup.restore', { path: kept })).toMatchObject(ok)
  expect(await s.api.call('auth.status')).toMatchObject({ data: { state: 'locked', shopName: 'Hamza Autos' } })
  await s.api.call('auth.unlock', { password: 'secret1' })
  const junk = join(dir(), 'junk.db')
  writeFileSync(junk, 'not a database')
  expect(await s.api.call('backup.restore', { path: junk })).toMatchObject(fail('BACKUP_INVALID'))
  expect(await s.api.call('settings.get')).toMatchObject({ data: { businessName: 'Hamza Autos' } })
  s.api.close()
})

test('a missing second folder warns without blocking the first', async () => {
  const s = setup()
  const second = dir()
  await s.api.call('setup.complete', { settings: { ...s.settings, backupFolder2: second }, password: 'secret1' })
  const { rmSync } = await import('node:fs')
  rmSync(second, { recursive: true })
  const result = await s.api.call('backup.now')
  expect(result).toMatchObject({ data: { warning: expect.stringContaining(second) } })
  expect(await s.api.call('backup.list', {})).toMatchObject({ data: [{ folder: s.usb }] })
  expect(await s.api.call('settings.save', { ...s.settings, backupFolder2: second, businessPhone: '1' })).toMatchObject(ok)
  s.api.close()
})

test('backup folder cannot be inside the app data', async () => {
  const s = setup()
  const inside = join(s.data, 'backups')
  mkdirSync(inside)
  expect(await s.api.call('setup.complete', { settings: { ...s.settings, backupFolder: inside }, password: 'secret1' }))
    .toMatchObject(fail('BACKUP_FOLDER_BAD'))
  expect(await s.api.call('auth.status')).toMatchObject({ data: { state: 'setup' } })
  s.api.close()
})

test('rotation keeps 30 days and the last file of each month', () => {
  const names = Array.from({ length: 70 }, (_, i) => `khata-${new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)}.db`)
  const gone = filesToDelete([...names, 'other.txt'])
  expect(gone).toHaveLength(70 - 30 - 1) // January's last file survives outside the 30
  expect(gone).not.toContain('khata-2026-01-31.db')
  expect(gone).not.toContain('other.txt')
})
