/** All money is integer paisa. */
export function safe(n: number): number {
  if (!Number.isSafeInteger(n)) throw new RangeError('Amount is too large')
  return n
}

/** round(a * b / c), half up, exact. All arguments are non-negative integers. */
export function mulDivRound(a: number, b: number, c: number): number {
  const den = BigInt(c)
  return safe(Number((BigInt(a) * BigInt(b) * 2n + den) / (den * 2n)))
}

/** "1,250.5" -> 125050. Returns null for anything that is not a plain non-negative amount. */
export function parseMoney(text: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim().replace(/,/g, ''))
  if (!m) return null
  const paisa = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(paisa) ? paisa : null
}

/** 125050 -> "1,250.50", 125000 -> "1,250" */
export function formatMoney(paisa: number): string {
  const abs = Math.abs(paisa)
  const rupees = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, ',')
  const rest = abs % 100
  return `${paisa < 0 ? '-' : ''}${rupees}${rest ? '.' + String(rest).padStart(2, '0') : ''}`
}
