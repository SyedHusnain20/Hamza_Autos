import type { PartyType } from '../../../shared/parties'
import { formatMoney, parseMoney } from '../../../shared/money'

export const INPUT = 'rounded border border-rule bg-white px-3 py-1.5'
/** The one panel style: white, with a thin rule border. */
export const PANEL = 'rounded border border-rule bg-white p-4'

export function money(text: string, what: string): number {
  const paisa = parseMoney(text.trim() || '0')
  if (paisa === null) throw new Error(`${what}: “${text}” is not an amount. Type numbers only.`)
  return paisa
}

/** Says in words who owes whom, so a minus sign never has to be read. */
export function balanceText(paisa: number, type: PartyType = 'supplier') {
  const [due, advance] = type === 'supplier' ? ['We owe', 'Advance with supplier'] : ['Owes us', 'Advance from customer']
  return paisa > 0 ? `${due} Rs. ${formatMoney(paisa)}` : paisa < 0 ? `${advance} Rs. ${formatMoney(-paisa)}` : 'Nothing due'
}
