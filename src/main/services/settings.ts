import type { Database } from 'better-sqlite3'
import { DomainError } from '../../shared/errors'
import type { Settings } from '../../shared/ipc'
import { businessDate } from '../../shared/time'
import { audit, run, sum, write } from './db'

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

const DATED = ['sales', 'purchases', 'payments', 'sale_returns', 'purchase_returns', 'stock_adjustments', 'expenses', 'money_moves']

export function saveSettings(db: Database, s: Settings): void {
  write(db, () => {
    const oldGoLive = getSetting(db, 'go_live_date')
    if (oldGoLive && s.goLiveDate > oldGoLive) {
      // Voided entries do not count: voiding is how a wrongly dated entry is corrected
      const earlier = DATED.reduce((n, table) =>
        n + sum(db, `SELECT count(*) FROM ${table} WHERE status = 'posted' AND business_date < ?`, s.goLiveDate), 0)
      if (earlier) throw new DomainError('GO_LIVE_TOO_LATE',
        `There are entries before ${s.goLiveDate}, so the first day of use cannot be moved there.`)
    }
    // These change every past cash figure, so the old and new values are kept
    const record = (key: string, value: string) => {
      const old = getSetting(db, key)
      if (old && old !== value) audit(db, 'setting', key, null, `${old} -> ${value}`)
      setSetting(db, key, value)
    }
    for (const [k, key] of Object.entries(TEXT)) {
      const value = s[k as keyof typeof TEXT]
      if (key === 'go_live_date') record(key, value)
      else setSetting(db, key, value)
    }
    for (const [method, paisa] of Object.entries(s.openingCash)) record(`opening_cash_${method}`, String(paisa))
  })
}
