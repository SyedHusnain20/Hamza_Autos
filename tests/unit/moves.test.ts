import { expect, test } from 'vitest'
import { closeDay, getDay } from '../../src/main/services/daybook'
import { cashBalance, profitAndLoss } from '../../src/main/services/ledger'
import { createMove, listMoves, voidMove } from '../../src/main/services/moves'
import { readSettings, saveSettings, setSetting } from '../../src/main/services/settings'
import { D, rs, shop } from '../helpers/shop'

test('transfers and owner money move cash without touching profit', () => {
  const s = shop()
  setSetting(s.db, 'opening_cash_cash', String(rs(10000)))
  createMove(s.db, { kind: 'transfer', fromMethod: 'cash', toMethod: 'bank', amountPaisa: rs(3000), businessDate: D })
  createMove(s.db, { kind: 'owner_took', fromMethod: 'cash', amountPaisa: rs(500), businessDate: D })
  const added = createMove(s.db, { kind: 'owner_added', toMethod: 'wallet', amountPaisa: rs(200), businessDate: D })
  const day = getDay(s.db, D)
  expect(day.cash.map((c) => [c.in, c.out, c.closing])).toEqual([[0, rs(3500), rs(6500)], [rs(3000), 0, rs(3000)], [rs(200), 0, rs(200)]])
  expect(day.moves.map((m) => m.docNo)).toEqual(['MV-000001', 'MV-000002', 'MV-000003'])
  expect(profitAndLoss(s.db, D, D).netProfit).toBe(0)
  closeDay(s.db, { date: D, countedPaisa: rs(6500) })
  expect(getDay(s.db, D).closing).toMatchObject({ expected: rs(6500) })

  voidMove(s.db, { id: added, reason: 'x' })
  expect(cashBalance(s.db, 'wallet')).toBe(0)
  expect(listMoves(s.db)[0]).toMatchObject({ voided: true })
  expect(() => voidMove(s.db, { id: added, reason: 'x' })).toThrow(expect.objectContaining({ code: 'ALREADY_VOIDED' }))
})

test('the two places must make sense', () => {
  const s = shop()
  const bad = (part: object) => () => createMove(s.db, { kind: 'transfer', amountPaisa: 1, businessDate: D, ...part } as never)
  expect(bad({ fromMethod: 'cash', toMethod: 'cash' })).toThrow()
  expect(bad({ fromMethod: 'cash' })).toThrow()
  expect(bad({ kind: 'owner_took', fromMethod: 'cash', toMethod: 'bank' })).toThrow()
  expect(bad({ kind: 'owner_added', fromMethod: 'cash' })).toThrow()
})

test('the first day of use cannot move past a money entry', () => {
  const s = shop()
  saveSettings(s.db, { ...readSettings(s.db), businessName: 'Shop', backupFolder: 'x', goLiveDate: '2026-12-01' })
  createMove(s.db, { kind: 'owner_added', toMethod: 'cash', amountPaisa: 1, businessDate: '2026-12-10' })
  expect(() => saveSettings(s.db, { ...readSettings(s.db), goLiveDate: '2026-12-11' })).toThrow(expect.objectContaining({ code: 'GO_LIVE_TOO_LATE' }))
})
