import type { Database } from 'better-sqlite3'
import { existsSync, rmSync } from 'node:fs'
import init from './migrations/0001_init.sql?raw'
import voids from './migrations/0002_voids.sql?raw'
import masterArchive from './migrations/0003_master_archive.sql?raw'
import salesScreen from './migrations/0004_sales_screen.sql?raw'
import moneyMoves from './migrations/0005_money_moves.sql?raw'
import khataBills from './migrations/0006_khata_bills.sql?raw'

// Append only. Never edit a migration that has shipped.
export const MIGRATIONS: readonly string[] = [init, voids, masterArchive, salesScreen, moneyMoves, khataBills]

/** Applies pending migrations in one transaction. Returns the backup path if one was written. */
export function migrate(db: Database, migrations: readonly string[] = MIGRATIONS): string | null {
  const from = db.pragma('user_version', { simple: true }) as number
  if (from > migrations.length) throw new Error('Database was created by a newer version of the app')
  if (from === migrations.length) return null

  let backup: string | null = null
  if (from > 0 && !db.memory) {
    backup = `${db.name}.before-v${migrations.length}.bak`
    if (existsSync(backup)) rmSync(backup)
    db.prepare('VACUUM INTO ?').run(backup)
  }
  db.transaction(() => {
    for (const sql of migrations.slice(from)) db.exec(sql)
    db.pragma(`user_version = ${migrations.length}`)
  }).immediate()
  return backup
}
