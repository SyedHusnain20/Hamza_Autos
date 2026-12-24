import { z } from 'zod'
import type { Channel } from './channels'
import type { ErrorCode } from './errors'

const password = z.string().min(6, 'Use at least 6 characters').max(100)
const folder = z.string().trim().max(400)
const money = z.int().min(0).max(100_000_000_000)

export const settingsInput = z.strictObject({
  businessName: z.string().trim().min(1, 'Enter the shop name').max(80),
  businessAddress: z.string().trim().max(150),
  businessPhone: z.string().trim().max(30),
  billFooter: z.string().trim().max(150),
  goLiveDate: z.iso.date(),
  openingCash: z.strictObject({ cash: money, bank: money, wallet: money }),
  backupFolder: folder.min(1, 'Choose a backup folder'),
  backupFolder2: folder
})

export const inputs = {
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
  'dialog.backupFile': z.undefined()
} satisfies Record<Channel, z.ZodType>

export type Settings = z.infer<typeof settingsInput>
export interface BackupFile { path: string; name: string; folder: string }
export interface Status { state: 'setup' | 'locked' | 'unlocked'; shopName: string; lastBackup: string; backupWarning: string }

export interface Outputs {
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
}

export type Reply<T> = { ok: true; data: T } | { ok: false; code: ErrorCode | 'UNEXPECTED'; message: string }
export type Api = { call: <C extends Channel>(channel: C, input?: z.input<(typeof inputs)[C]>) => Promise<Reply<Outputs[C]>> }
