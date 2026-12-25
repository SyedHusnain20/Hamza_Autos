import type { Settings } from '../../shared/ipc'
import { formatMoney } from '../../shared/money'
import { ENTRY, type PartyDetail, type PartyType } from '../../shared/parties'
import type { Statement } from '../../shared/purchases'
import { balance, esc } from './bill'

/** The A4 statement. Typed notes are left out on purpose: the party sees this. */
export function statementHtml(type: PartyType, party: PartyDetail, s: Statement, shop: Settings, from?: string, to?: string): string {
  const rows = s.rows.map((r) => `<tr><td>${esc(r.date)}</td><td>${ENTRY[type][r.docNo.slice(0, 2)] ?? ''}${r.method ? ` (${esc(r.method)})` : ''}</td>
    <td>${esc(r.docNo)}</td><td class="n">${r.amount > 0 ? '+' : ''}${formatMoney(r.amount)}</td><td class="n">${balance(r.balance)}</td></tr>`).join('')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>
@page { size: A4; margin: 12mm; }
body { font: 13px "Segoe UI", Arial, sans-serif; color: #000; background: #fff; margin: 0; font-variant-ligatures: none; }
@media screen { body { padding: 32px; } html::-webkit-scrollbar { display: none; } }
table { width: 100%; border-collapse: collapse; }
td, th { padding: 4px 6px; text-align: left; border-bottom: 1px solid #bbb; }
tr { break-inside: avoid; }
.n { text-align: right; white-space: nowrap; }
h1 { margin: 0; } .head { text-align: center; font-weight: normal; }
</style></head><body><table><thead><tr><th colspan="5" class="head"><h1>${esc(shop.businessName)}</h1>
<div>${esc(shop.businessAddress)}</div><div>${esc(shop.businessPhone)}</div>
<p>Statement of <b>${esc(party.name)}</b>, ${from ? esc(from) : 'from the start'} to ${to ? esc(to) : 'today'}</p></th></tr>
<tr><th>Date</th><th>Entry</th><th>Number</th><th class="n">Amount</th><th class="n">Balance</th></tr></thead><tbody>
<tr><td></td><td>Opening balance</td><td></td><td></td><td class="n">${balance(s.opening)}</td></tr>${rows}
<tr><th colspan="4">Closing balance</th><th class="n">Rs. ${balance(s.closing)}</th></tr></tbody></table></body></html>`
}
