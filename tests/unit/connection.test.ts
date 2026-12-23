import { expect, test } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../../src/main/db/connection'
import { pingInput } from '../../src/shared/ipc'

test('database opens with safe pragmas', () => {
  const db = openDatabase(join(mkdtempSync(join(tmpdir(), 'apk-')), 't.db'))
  expect(db.pragma('journal_mode', { simple: true })).toBe('wal')
  expect(db.pragma('synchronous', { simple: true })).toBe(2)
  expect(db.pragma('foreign_keys', { simple: true })).toBe(1)
  db.close()
})
test('ping rejects unexpected input', () => {
  expect(() => pingInput.parse({ x: 1 })).toThrow()
})
