import type { Database } from 'better-sqlite3'
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'
import { DomainError } from '../../shared/errors'
import { write } from './db'
import { getSetting, setSetting } from './settings'

const hash = (secret: string, salt: string) => scryptSync(secret, salt, 32).toString('hex')

function store(db: Database, key: 'password' | 'recovery', secret: string) {
  const salt = randomBytes(16).toString('hex')
  setSetting(db, `${key}_hash`, `${salt}:${hash(secret, salt)}`)
}

function matches(db: Database, key: 'password' | 'recovery', secret: string): boolean {
  const [salt, expected] = getSetting(db, `${key}_hash`).split(':')
  if (!salt || !expected) return false
  return timingSafeEqual(Buffer.from(hash(secret, salt), 'hex'), Buffer.from(expected, 'hex'))
}

// No 0/O or 1/I/L, because the owner writes this down by hand
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const clean = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')

function newRecoveryCode(db: Database): string {
  const code = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  store(db, 'recovery', code)
  return code.replace(/(.{4})(?=.)/g, '$1-')
}

export const hasPassword = (db: Database) => getSetting(db, 'password_hash') !== ''

export function setPassword(db: Database, password: string): string {
  return write(db, () => {
    store(db, 'password', password)
    return newRecoveryCode(db)
  })
}

export function checkPassword(db: Database, password: string): void {
  if (!matches(db, 'password', password)) throw new DomainError('WRONG_PASSWORD')
}

export function changePassword(db: Database, current: string, next: string): void {
  checkPassword(db, current)
  write(db, () => store(db, 'password', next))
}

/** A recovery code works once: resetting the password issues a new one. */
export function recover(db: Database, code: string, next: string): string {
  if (!matches(db, 'recovery', clean(code))) throw new DomainError('WRONG_RECOVERY_CODE')
  return setPassword(db, next)
}

export function replaceRecoveryCode(db: Database, password: string): string {
  checkPassword(db, password)
  return write(db, () => newRecoveryCode(db))
}
