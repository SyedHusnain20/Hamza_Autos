import { expect, test } from 'vitest'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../../src/main/db/connection'
import { MIGRATIONS, migrate } from '../../src/main/db/migrate'
import { formatMoney, mulDivRound, parseMoney } from '../../src/shared/money'
import { businessDate } from '../../src/shared/time'

test('money', () => {
  expect(parseMoney('1,250.5')).toBe(125050)
  expect(parseMoney('0.07')).toBe(7)
  for (const bad of ['', '-1', '1.234', 'abc']) expect(parseMoney(bad)).toBeNull()
  expect(formatMoney(125050)).toBe('1,250.50')
  expect(formatMoney(-100000000)).toBe('-1,000,000')
  expect(mulDivRound(5, 1, 2)).toBe(3)
})
test('business date rolls over at midnight Pakistan time', () => {
  expect(businessDate(Date.parse('2026-12-23T18:59:59Z'))).toBe('2026-12-23')
  expect(businessDate(Date.parse('2026-12-23T19:00:00Z'))).toBe('2026-12-24')
})
test('migrates from empty, then upgrades with a backup, and rolls back a failure', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'apk-')), 't.db')
  const db = openDatabase(file)
  expect(migrate(db)).toBeNull()
  expect(db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)

  const broken = [...MIGRATIONS, 'CREATE TABLE half (x); NOT SQL;']
  expect(() => migrate(db, broken)).toThrow()
  expect(db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
  expect(db.prepare("SELECT count(*) FROM sqlite_master WHERE name = 'half'").pluck().get()).toBe(0)

  const backup = migrate(db, [...MIGRATIONS, 'CREATE TABLE next (x)'])
  expect(backup && existsSync(backup)).toBe(true)
  expect(() => migrate(db)).toThrow(/newer version/)
  db.close()
})
test('upgrading a version 1 database keeps its stock movements', () => {
  const db = openDatabase(join(mkdtempSync(join(tmpdir(), 'apk-')), 'v1.db'))
  migrate(db, MIGRATIONS.slice(0, 1))
  db.exec(`INSERT INTO item_names VALUES (1,'Bearing',0); INSERT INTO companies VALUES (1,'NSK',0);
    INSERT INTO items (id,name_id,company_id,code,search_text,created_at,updated_at) VALUES (1,1,1,'A','a',0,0);
    INSERT INTO stock_movements VALUES (1,1,'opening',2,200,'items',1,0)`)
  expect(migrate(db)).not.toBeNull()
  expect(db.prepare('SELECT value_delta_paisa FROM stock_movements').pluck().all()).toEqual([200])
  db.close()
})
