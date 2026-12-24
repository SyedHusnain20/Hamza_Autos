# Phase 7: customers and sales

## Built
Customer list, form and khata. Sale form with live cost and profit, stock guard, Add purchase and Fix stock
shortcuts. Sale list, view and void. A4 bill: print, PDF, picture. Migration 0004.

## Where things are
- `services/sales.ts` `costLines`: used by both saving and the live preview.
- `services/bill.ts`: the bill as HTML. `printer.ts`: the only Electron part of printing.
- `services/parties.ts`: customers and suppliers. Walk-in is excluded here.

## To check on the shop laptop
Real printer, WhatsApp Web paste, OneDrive and USB folders, timed 5-line sale.

## Not built
Warning on leaving a half-entered sale (Phase 12). Sale returns screen (Phase 10).
