/** Pakistan is a fixed UTC+5 with no daylight saving. */
export function businessDate(epochMs: number = Date.now()): string {
  return new Date(epochMs + 5 * 3_600_000).toISOString().slice(0, 10)
}

/** "2026-12-25_142501" in Pakistan time, for backup file names. */
export function fileStamp(epochMs: number = Date.now()): string {
  return new Date(epochMs + 5 * 3_600_000).toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '')
}
