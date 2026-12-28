import type { Settings } from '../../shared/ipc'
import { formatMoney } from '../../shared/money'
import type { SaleDetail } from '../../shared/sales'

export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const balance = (paisa: number) => (paisa < 0 ? `${formatMoney(-paisa)} (advance)` : formatMoney(paisa))

/** Shared by every printed bill. */
export const STYLE = `@page { size: A4; margin: 12mm; }
body { font: 13px "Segoe UI", Arial, sans-serif; color: #000; background: #fff; margin: 0; font-variant-ligatures: none; }
@media screen { body { padding: 32px; } html::-webkit-scrollbar { display: none; } }
table { width: 100%; border-collapse: collapse; }
td, th { padding: 4px 6px; text-align: left; vertical-align: top; }
.lines tbody td { border-bottom: 1px solid #bbb; }
.lines th.col { border-bottom: 2px solid #000; }
tr { break-inside: avoid; }
.n { text-align: right; white-space: nowrap; }
h1 { margin: 0; font-size: 24px; }
.head { text-align: center; font-weight: normal; padding-bottom: 10px; }
.meta { display: flex; justify-content: space-between; gap: 16px; text-align: left; margin-top: 8px; }
.sums { width: 55%; margin: 10px 0 0 auto; break-inside: avoid; }
.strong td { font-weight: bold; border-top: 1px solid #000; }
.void { text-align: center; font-size: 32px; font-weight: bold; border: 4px solid #000; margin-bottom: 8px; }
footer { text-align: center; margin-top: 24px; font-size: 12px; }
`

/** The A4 bill. It is built only from printable fields: cost and profit must never appear. */
export function billHtml(sale: SaleDetail, shop: Settings): string {
  const rows = sale.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.label)}</td><td class="n">${l.qty}</td>
    <td class="n">${formatMoney(l.unitPricePaisa)}</td><td class="n">${formatMoney(l.totalPaisa)}</td></tr>`).join('')
  const sum = (label: string, value: string, strong = false) =>
    `<tr${strong ? ' class="strong"' : ''}><td>${label}</td><td class="n">Rs. ${value}</td></tr>`
  const money = sale.walkIn
    ? sum('Received', formatMoney(sale.receivedPaisa))
    : sum('Previous balance', balance(sale.previousPaisa)) + sum('This bill', formatMoney(sale.totalPaisa))
      + sum('Paid', formatMoney(sale.receivedPaisa))
      + sum('New balance', balance(sale.previousPaisa + sale.totalPaisa - sale.receivedPaisa), true)
  // The shop header sits inside <thead>, so it repeats on every printed page
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(sale.docNo)}</title><style>
${STYLE}</style></head><body>
<table class="lines"><thead>
<tr><th colspan="5" class="head">${sale.voided ? '<div class="void">VOID</div>' : ''}<h1>${esc(shop.businessName)}</h1>
<div>${esc(shop.businessAddress)}</div><div>${esc(shop.businessPhone)}</div>
<div class="meta"><span>Bill <b>${esc(sale.docNo)}</b></span><span>Customer: <b>${esc(sale.customer)}</b>${sale.phone ? ` (${esc(sale.phone)})` : ''}</span><span>Date: ${esc(sale.date)}</span></div></th></tr>
<tr><th class="col">#</th><th class="col">Item</th><th class="col n">Qty</th><th class="col n">Price</th><th class="col n">Amount</th></tr>
</thead><tbody>${rows}</tbody></table>
<table class="sums">${sum('Subtotal', formatMoney(sale.subtotalPaisa))}${sum('Discount', formatMoney(sale.discountPaisa))}
${sum('Total', formatMoney(sale.totalPaisa), true)}${money}</table>
<footer>${esc(shop.billFooter)}</footer>
</body></html>`
}
