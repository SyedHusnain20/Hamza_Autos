import Database from 'better-sqlite3'
import { existsSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { DomainError } from '../../shared/errors'
import type { BackupFile } from '../../shared/ipc'
import { fileStamp } from '../../shared/time'
import { MIGRATIONS } from '../db/migrate'

// The time is optional so that backups made by earlier versions are still listed
const NAME = /^khata-(\d{4}-\d{2}-\d{2})(_\d{6})?\.db$/
const KEEP_DAYS = 30

/** Throws unless the file is a sound database that this version of the app can open. */
export function checkBackup(file: string): void {
  let db: Database.Database | undefined
  try {
    db = new Database(file, { readonly: true, fileMustExist: true })
    const version = db.pragma('user_version', { simple: true }) as number
    if (db.pragma('integrity_check', { simple: true }) !== 'ok' || version < 1 || version > MIGRATIONS.length)
      throw new Error('failed check')
    db.prepare('SELECT count(*) FROM settings').get()
  } catch {
    throw new DomainError('BACKUP_INVALID')
  } finally {
    db?.close()
  }
}

/** A consistent snapshot, checked before it replaces any earlier file of the same name. */
export function snapshot(db: Database.Database, target: string): void {
  const temp = `${target}.tmp`
  rmSync(temp, { force: true })
  db.prepare('VACUUM INTO ?').run(temp)
  checkBackup(temp)
  renameSync(temp, target)
}

/** Keeps every file of the latest 30 backup days, plus the last file of every older month. */
export function filesToDelete(names: string[]): string[] {
  const files = names.filter((n) => NAME.test(n)).sort().reverse()
  const days = new Set<string>()
  const months = new Set<string>()
  return files.filter((name) => {
    days.add(name.slice(6, 16))
    const month = name.slice(6, 13)
    const lastOfMonth = !months.has(month)
    months.add(month)
    return days.size > KEEP_DAYS && !lastOfMonth
  })
}

/** One failing folder (for example a missing USB drive) never blocks the other. */
export function backupTo(db: Database.Database, folders: string[], at: number = Date.now()): { done: number; warning: string } {
  const failed: string[] = []
  let done = 0
  for (const folder of folders.filter(Boolean)) {
    try {
      if (!existsSync(folder)) throw new Error('Folder not found')
      // Never replace an earlier backup: it may hold data that this database no longer has
      let time = at
      while (existsSync(join(folder, `khata-${fileStamp(time)}.db`))) time += 1000
      snapshot(db, join(folder, `khata-${fileStamp(time)}.db`))
      for (const old of filesToDelete(readdirSync(folder))) rmSync(join(folder, old))
      done++
    } catch {
      failed.push(folder)
    }
  }
  return { done, warning: failed.length ? `Backup failed for: ${failed.join(', ')}` : '' }
}

export function listBackups(folders: string[]): BackupFile[] {
  return folders.filter((f) => f && existsSync(f))
    .flatMap((folder) => readdirSync(folder).filter((n) => NAME.test(n)).map((name) => ({ path: join(folder, name), name, folder })))
    .sort((a, b) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0))
}

export function assertBackupFolders(folders: string[], appData: string): void {
  const used = folders.filter(Boolean).map((f) => resolve(f))
  const inside = (f: string) => f === resolve(appData) || f.startsWith(resolve(appData) + sep)
  if (used.some((f) => !existsSync(f) || inside(f)) || new Set(used).size !== used.length)
    throw new DomainError('BACKUP_FOLDER_BAD')
}
