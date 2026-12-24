/** Pakistan is a fixed UTC+5 with no daylight saving. */
export function businessDate(epochMs: number = Date.now()): string {
  return new Date(epochMs + 5 * 3_600_000).toISOString().slice(0, 10)
}
