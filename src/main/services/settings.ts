import type { Database } from 'better-sqlite3'
import type { Settings } from '../../shared/ipc'
import { businessDate } from '../../shared/time'
import { run, write } from './db'

export const getSetting = (db: Database, key: string) =>
  (db.prepare('SELECT value FROM settings WHERE key = ?').pluck().get(key) as string | undefined) ?? ''
export const setSetting = (db: Database, key: string, value: string) =>
  run(db, 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value)

const TEXT = {
  businessName: 'business_name', businessAddress: 'business_address', businessPhone: 'business_phone',
  billFooter: 'bill_footer', goLiveDate: 'go_live_date', backupFolder: 'backup_folder', backupFolder2: 'backup_folder_2'
} as const

export function readSettings(db: Database): Settings {
  const text = Object.fromEntries(Object.entries(TEXT).map(([k, key]) => [k, getSetting(db, key)])) as Record<keyof typeof TEXT, string>
  const cash = (m: string) => Number(getSetting(db, `opening_cash_${m}`) || 0)
  return { ...text, goLiveDate: text.goLiveDate || businessDate(), openingCash: { cash: cash('cash'), bank: cash('bank'), wallet: cash('wallet') } }
}

export function saveSettings(db: Database, s: Settings): void {
  write(db, () => {
    for (const [k, key] of Object.entries(TEXT)) setSetting(db, key, s[k as keyof typeof TEXT])
    for (const [method, paisa] of Object.entries(s.openingCash)) setSetting(db, `opening_cash_${method}`, String(paisa))
  })
}
