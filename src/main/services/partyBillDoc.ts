import type { Settings } from '../../shared/ipc'
import type { BillDetail } from '../../shared/khata'
import { formatMoney } from '../../shared/money'
import { balance, esc, STYLE } from './bill'

const METHOD = { cash: 'Cash', bank: 'Bank', wallet: 'Wallet' }

/**
 * The A4 khata bill. The totals are the figures stored on the bill, so a reprint does not change them.
 * Cost, profit and typed notes are left out: the party sees this.
 */
export function partyBillHtml(bill: BillDetail, shop: Settings): string {
  const customer = bill.type === 'customer'
  const title = customer ? 'Bill' : 'Purchase bill'
  const rows = bill.entries.map((e) => `<tr><td>${esc(e.date)}</td><td>${esc(e.label)}</td><td class="n">${e.qty}</td>
    <td class="n">${formatMoney(e.pricePaisa)}</td><td class="n">${formatMoney(e.totalPaisa)}</td></tr>`).join('')
  const returned = bill.returns.map((r) => `<tr><td>${esc(r.date)}</td><td>${esc(r.items)}${r.cashBackPaisa
    ? `<div>Cash given back: Rs. ${formatMoney(r.cashBackPaisa)}</div>` : ''}</td><td class="n">${r.qty}</td>
    <td class="n">${formatMoney(r.valuePaisa)}</td></tr>`).join('')
  const paid = bill.payments.map((p) => `<tr><td>${esc(p.date)}</td><td>${METHOD[p.method]}${p.advanceBack
    ? (customer ? ' (advance given back)' : ' (advance received back)') : ''}</td><td class="n">${formatMoney(p.amountPaisa)}</td></tr>`).join('')

  const sum = (label: string, value: string, strong = false) =>
    `<tr${strong ? ' class="strong"' : ''}><td>${label}</td><td class="n">${value}</td></tr>`
  const rs = (paisa: number) => `Rs. ${balance(paisa)}`
  const sums = sum('This bill', rs(bill.subtotalPaisa)) + sum('Previous balance', rs(bill.previousPaisa))
    + sum('Grand total', rs(bill.totalPaisa), true) + sum('Returns', rs(bill.returnsPaisa))
    + sum('Total paid', bill.paidPaisa ? rs(bill.paidPaisa) : 'not paid yet')
    + (bill.advanceBackPaisa ? sum(customer ? 'Advance given back' : 'Advance received back', rs(bill.advanceBackPaisa)) : '')
    + sum('Remaining', rs(bill.remainingPaisa), true)

  // The shop header sits inside <thead>, so it repeats on every printed page
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(bill.docNo)}</title><style>
${STYLE}h2 { font-size: 15px; margin: 16px 0 4px; }
</style></head><body>
<table class="lines"><thead>
<tr><th colspan="5" class="head"><h1>${esc(shop.businessName)}</h1>
<div>${esc(shop.businessAddress)}</div><div>${esc(shop.businessPhone)}</div>
<div class="meta"><span>${title} <b>${esc(bill.docNo)}</b></span><span>${customer ? 'Customer' : 'Supplier'}: <b>${esc(bill.name)}</b>${bill.phone ? ` (${esc(bill.phone)})` : ''}</span><span>Date: ${esc(bill.date)}</span></div></th></tr>
<tr><th class="col">Date</th><th class="col">Item</th><th class="col n">Qty</th><th class="col n">Rate</th><th class="col n">Amount</th></tr>
</thead><tbody>${rows || '<tr><td colspan="5">No items on this bill.</td></tr>'}</tbody></table>
${returned && `<h2>Returned goods</h2><table class="lines"><thead><tr><th class="col">Date</th><th class="col">Item</th><th class="col n">Qty</th><th class="col n">Amount</th></tr></thead><tbody>${returned}</tbody></table>`}
<table class="sums">${sums}</table>
${paid && `<h2>Payments</h2><table class="lines"><thead><tr><th class="col">Date</th><th class="col">Method</th><th class="col n">Amount</th></tr></thead><tbody>${paid}</tbody></table>`}
<footer>${esc(shop.billFooter)}</footer>
</body></html>`
}
