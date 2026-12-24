import { formatMoney, parseMoney } from '../../../shared/money'

export const INPUT = 'rounded border border-rule bg-white px-3 py-1.5'

export function money(text: string, what: string): number {
  const paisa = parseMoney(text.trim() || '0')
  if (paisa === null) throw new Error(`${what}: “${text}” is not an amount. Type numbers only.`)
  return paisa
}

/** Says in words who owes whom, so a minus sign never has to be read. */
export const balanceText = (paisa: number) =>
  paisa > 0 ? `We owe Rs. ${formatMoney(paisa)}` : paisa < 0 ? `Advance with supplier Rs. ${formatMoney(-paisa)}` : 'Nothing due'
