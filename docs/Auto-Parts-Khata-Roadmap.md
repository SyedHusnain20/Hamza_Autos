# Auto Parts Khata: Project Roadmap and Master Specification

**Version:** 1.0 | **Date:** 24 December 2026 | **Status:** Phases 2 to 10 built (see Instructions.MD and docs/phase-10-notes.md)
**Working title:** Auto Parts Khata (rename freely)
**Developer:** Engr. Syed Hasnain Zainulabdin, freelance developer at R&R Digital Solutions (Hyderabad, Sindh, Pakistan)
**Developer background (so you can calibrate explanations):** strong in Python and TypeScript, has shipped an offline Electron + TypeScript + better-sqlite3 desktop app ("Ghousia Chicken Khata") for a chicken-shop client. This project reuses that approach and adds stock management and profit calculation.

---

## 0. How to use this document

This file is the complete hand-over from a long design conversation with a previous AI assistant. It contains everything decided so far. Read all of it before writing any code.

**Rules for the AI reading this:**

1. **Decisions marked DECIDED in section 2 are binding.** They came directly from the developer. Do not change them without asking.
2. **PROPOSED items are defaults** the previous assistant recommended and the developer did not object to. Use them, but if you see a better option, say so and ask.
3. **ASSUMED and OPEN items need confirmation.** Ask the developer, or the client through the developer.
4. **Work one phase at a time** (section 6). Finish a phase, run its acceptance checks, then move on. Do not jump ahead.
5. **Money and stock logic must be correct before anything is pretty.** Every rule in section 4 gets automated tests.
6. **Verify package versions at install time.** Use the current stable release of each tool. Pin exact versions in the lockfile.
7. When you are unsure, ask. A wrong guess in an accounting app costs the client money.

**How to start in a new chat:** paste this whole file, then write: *"Read the document. Summarise the project back to me in 10 lines, list any open questions, then start Phase 1."*

---

## 1. Project overview

### 1.1 What we are building

An **offline Windows desktop application** for an **auto parts supplier** in Pakistan. It manages:

- **Stock** of roughly 1,000 distinct auto parts spread over a shop and several warehouses.
- **Suppliers' khata** (what the shop owes each supplier) and **customers' khata** (what each customer owes the shop).
- A **daily ledger** (day book) of every sale, purchase, payment and expense.
- **Profit and loss** calculated from real purchase costs, not guesses.

"Khata" is the traditional credit ledger kept by shopkeepers in South Asia, recording who owes whom.

### 1.2 Business context

- The client is a shopkeeper who sells auto parts (for example bearings, in different brands and sizes, for different vehicles). He has a shop and one or more warehouses.
- All records are currently in **manual pen-registers**. Every item must be typed in by hand during setup.
- Prices are in **PKR**. The business day follows **Pakistan Standard Time (UTC+5, no daylight saving)**.
- Stock is bought from suppliers (often on credit) and sold to customers (cash or credit).

### 1.3 Why the earlier app is not enough

The developer already built a khata app for a chicken shop. It tracks parties, a daily ledger and bills, but it has **no stock management and no real profit calculation**. That was fine because chicken is bought and sold within a day. Auto parts sit on shelves for months, so:

- "Sales minus purchases" gives the wrong profit. Profit must be calculated from the **cost of the exact pieces sold**.
- The shopkeeper must know **how many of each item are left** and what the stock is worth.
- Customers must be **blocked from being sold more than is in stock**.

### 1.4 Users and environment

| Item | Decision |
|---|---|
| Users | One person (the shopkeeper). Single account, single role. |
| Computer | One Windows 10/11 laptop. No server, no second PC. |
| Network | None required. The app makes **zero network calls**. |
| Printing | A4 printer only (bills, statements, reports). |
| Language | English only. Item names contain only English. |
| Login | A start-up password. No database encryption. |
| Hardware assumption | Low-end laptop. Target 4 GB RAM and a slow disk. Power cuts can happen, so the database must survive them. |

### 1.5 Goals (all achievable, all testable)

| # | Goal | How we measure it |
|---|---|---|
| G1 | Replace the pen-registers for daily work | Every purchase, sale, payment, return and expense can be recorded in the app |
| G2 | Stock is always correct | Quantity never goes below zero; quantity equals the sum of stock movements (automated invariant test) |
| G3 | Instant search | Results in under 100 ms across 5,000 items |
| G4 | Trustworthy profit | Per bill, per day, per month; matches hand-calculated test cases to the paisa |
| G5 | Exact khata | Party balances and printable statements reconcile with underlying documents |
| G6 | No data loss | Automatic backups, tested restore, automatic backup before every database migration |
| G7 | Fast data entry | New item in under 20 seconds by keyboard; a 5-line sale in under a minute |
| G8 | Fully offline | No internet needed for any feature |

### 1.6 Non-goals for version 1

These are deliberately **excluded** to keep version 1 deliverable. See section 10 for the backlog.

- Multi-user, roles, or network and cloud sync
- Excel or CSV import (items are typed in manually)
- Thermal receipt printing, barcode scanning and label printing
- Urdu or right-to-left text
- Sales-tax or FBR tax-invoice integration. **Ask the client whether he is required to issue tax invoices.** If yes, that is a separate compliance task.
- Cheque clearing tracking, price tiers, quotations, vehicle-compatibility database
- Per-warehouse quantities and stock transfers (warehouses are tags only, see D-08)
- Mobile app, auto-update, database encryption

---

## 2. Decision log

**Status legend:** DECIDED = stated by the developer, binding. PROPOSED = recommended by the previous assistant, treat as default. ASSUMED = inferred, confirm. OPEN = unanswered.

| ID | Decision | Status |
|---|---|---|
| D-01 | Offline desktop app for Windows 10/11 on one laptop; no network features | DECIDED |
| D-02 | Single user, single account, single role | DECIDED |
| D-03 | A start-up password is enough; no database encryption | DECIDED |
| D-04 | A4 printing only | DECIDED |
| D-05 | English only; no Urdu | DECIDED |
| D-06 | Unit of measure is "per piece" only; no sets, packs or conversions | DECIDED |
| D-07 | Items are entered manually from pen-registers; no import feature | DECIDED |
| D-08 | Warehouses are **tags/categories**. The shopkeeper can add unlimited warehouses. Each item belongs to **at least one** warehouse. Warehouses are used to filter rows and improve search. An item has **one total quantity**, not one per warehouse. | DECIDED |
| D-09 | Purchase price is typed when buying from a supplier. Selling price is typed on every sale (no stored default price). Profit is calculated. | DECIDED |
| D-10 | A sale is **blocked** if the requested quantity is more than the quantity on hand, including when stock is 0 | DECIDED |
| D-11 | Item attributes: name, company, desc (optional, 3 to 4 words, display only, no logic), code (the real discriminator, for example `48x48` or `10-B80`), items left, purchase price per piece | DECIDED |
| D-12 | Main modules: items, suppliers, customers, daily ledger. Core forms: item entry, supplier purchases, customer sales | DECIDED |
| D-13 | Stack: Electron + TypeScript + React + SQLite (section 5) | PROPOSED |
| D-14 | Costing method: **moving weighted average**, implemented as stock value plus quantity (section 4) | PROPOSED |
| D-15 | An item is unique by **(name, company, code)**, case-insensitive. Different companies may use the same code. | DECIDED |
| D-16 | Also in version 1: payments in and out, sale returns, purchase returns, voids, stock adjustments, expenses, cash by payment method, reports | PROPOSED |
| D-17 | All money is stored as **integer paisa**; no floating-point money anywhere | PROPOSED |
| D-18 | Posted documents are **immutable**. Mistakes are fixed by **void** (with reversal) and re-entry. Parties and items with history are **archived, never deleted**. | PROPOSED |
| D-19 | The live database sits in the local app-data folder. **Backups** are written to a user-chosen folder (OneDrive, USB, etc.). This differs from the chicken app, which keeps the live file in OneDrive. | PROPOSED |
| D-20 | Costing follows **posting order** (when the entry was saved), not the business date typed on it | PROPOSED |
| D-21 | Discounts are **bill-level only** in version 1; a line discount is done by editing the line price | DECIDED |
| D-22 | Negative stock adjustments (loss, damage) count as **stock loss** in net profit, shown on their own line | PROPOSED |
| D-23 | The "stock is 0" block offers two shortcuts: **Add purchase** and **Fix stock** | PROPOSED |
| D-24 | At first run, generate a **recovery code** the owner writes down, in case the password is forgotten | PROPOSED |
| D-25 | A built-in **Walk-in Customer** exists; walk-in sales must be paid in full | PROPOSED |
| D-26 | Optional per-item **reorder level** with a low-stock list | PROPOSED |
| D-27 | Sequential document numbers per type, never reused, even after a void (format in section 3) | PROPOSED |
| D-28 | Opening balances for customers, suppliers, cash and stock are entered once at go-live | PROPOSED |
| D-29 | Bill footer: "Powered by R&R Digital Solutions". Shop header: **Hamza Autos**, Orient Plaza Hyderabad, 03003241123 | DECIDED |
| D-30 | No separate cheque method. A cheque is recorded as **cash** or **bank**, wherever the money lands (note it in the note field) | DECIDED |
| D-31 | Voiding a paid bill: the app **asks** each time whether to refund or keep the money as the customer's advance. Walk-in: refund only | DECIDED |
| D-32 | Walk-in returns are always refunded in cash | DECIDED |
| D-33 | Backups go to **both** OneDrive and a USB drive (two folders). A missing USB drive shows a warning and does not block the other copy | DECIDED |
| D-34 | No customer credit-limit warning in version 1 | DECIDED |
| D-35 | Bill numbers are `SL-000001` onwards, with no yearly reset | ASSUMED |
| D-36 | Shop is not sales-tax registered yet, so no tax or FBR invoicing in version 1 | DECIDED |
| D-37 | No cost correction line on purchase void or return; section 4.2 applies as written | DECIDED |
| D-38 | Sale return void refused if stock would go negative; sale void needs returns voided first, then refund or advance (walk-in refund); adjustments can be voided | DECIDED |
| D-39 | A named customer may pay more than the bill (the extra reduces the old balance); walk-in pays exactly | DECIDED |
| D-40 | Voiding an overpaid sale with a refund gives back only the bill amount | DECIDED |
| D-41 | Stock adjustment reason "opening entry mistake" corrects stock without touching profit | DECIDED |
| D-42 | A reprinted bill shows the previous balance as it was when the bill was made | DECIDED |
| D-43 | Backup file names include the time, so a later backup never replaces an earlier one | DECIDED |
| D-44 | A payment above the balance due is allowed as an advance, after a warning | DECIDED |
| D-45 | A refund cannot exceed the advance held | DECIDED |
| D-46 | A payment received on a bill can be voided, with a warning about the reprinted bill | DECIDED |
| D-47 | A sale return's refund is voided only with its return | DECIDED |
| D-48 | Payments apply to the party balance; no bill link on the Payments screen (replaces the optional link in 3.6) | DECIDED |
| D-49 | Daily ledger "Received" is money from customers only, all methods; refunds are shown separately; the money table includes every movement | DECIDED |
| D-50 | "Credit given" is the unpaid part of each bill of the day, never below zero per bill; voided payments do not count | DECIDED |
| D-51 | Close day is cash only; a day can be closed again, the old figures are logged, and later changes to expected cash are shown | DECIDED |
| D-52 | Entries dated before the go-live date are refused | DECIDED |
| D-53 | Future-dated entries are refused | DECIDED |
| D-54 | An expense larger than the money held in its method warns but does not block | DECIDED |
| D-55 | Lists show voided entries marked VOID and leave them out of totals | DECIDED |
| D-56 | Back-dated purchases ask for confirmation, like sales and payments | DECIDED |
| D-57 | Dashboard shows gross and net profit and sales as billed; receivable and payable exclude advances | DECIDED |
| D-58 | Changing opening cash or the go-live date asks for confirmation and is logged; go-live cannot move past existing entries | DECIDED |
| D-59 | Transfer between cash, bank and wallet, and owner took or added money, move money without touching profit | DECIDED |
| D-60 | A named customer’s return gives cash up to the advance held after the return is credited, and never more than the return; walk-in gets the full value; cash only | DECIDED |
| D-61 | A return or void that puts stock or money on an archived item, customer or supplier restores it | DECIDED |
| D-62 | A return dated before its sale or purchase is refused | DECIDED |
| D-63 | Back-dated returns and adjustments ask for confirmation; adjustments have a date | DECIDED |
| D-64 | The bill is unchanged by a return; no return slip; the return shows on the statement | DECIDED |
| D-65 | Profit on sale rows is net of returns, and returned quantities are shown | DECIDED |
| D-66 | A purchase return has no money-back option; use Payments, Refund from supplier | DECIDED |

---

## 3. Functional specification

### 3.1 Modules at a glance

| Module | Purpose |
|---|---|
| Setup masters | Warehouses, item names, companies, expense categories, business profile |
| Items | The catalogue and live stock (about 1,000 items) |
| Suppliers and purchases | Supplier profiles, buying stock, supplier khata |
| Customers and sales | Customer profiles, selling stock, A4 bills, customer khata |
| Payments | Money received from customers, money paid to suppliers, refunds |
| Returns, voids, adjustments | Fixing mistakes and recording loss or damage |
| Expenses | Rent, electricity, salary, transport, other costs |
| Daily ledger | Day book, cash by method, daily profit |
| Reports and dashboard | Stock, profit, ageing, statements, Excel export |
| Settings and safety | Start-up password, backups, restore, business details |

### 3.2 Items

**Fields**

| Field | Rules |
|---|---|
| Name | Required. Picked from a master list (type to search, or create on the spot). Example: Bearing. Case-insensitive unique in the master list. |
| Company | Required. Picked from a master list. Example: NSK, or a Chinese brand. One name can have many companies. |
| Code | Required. The real discriminator (size or part code, such as `48x48`, `10-B80`). Case-insensitive. |
| Desc | Optional. 3 to 4 words, for staff convenience only (for example "Corolla GLI front"). Searchable, no business logic. Soft limit 60 characters. |
| Warehouses | Required, **at least one**, any number allowed. Tags only. |
| Qty on hand ("items left") | Integer, never negative. Changed only by posted documents and adjustments, never typed directly after creation. |
| Stock value | Internal integer paisa. Average cost shown to the user = stock value / quantity. |
| Reorder level | Optional integer. Drives the low-stock list. |
| Archived | Items with history are archived, not deleted. Unused items may be deleted. |

**Uniqueness:** (name, company, code) must be unique, case-insensitive (D-15). The same name and company may have several items with different codes (for example one for Corolla GLI, another for a different Toyota).

**Example scale:** 100 names, 400 companies, 1,000 codes means 1,000 distinct items.

**Item entry form (built for 1,000 manual entries)**

- Name and Company are searchable dropdowns with inline "create new".
- Warehouses are multi-select chips; the last used selection is remembered.
- Opening quantity and opening cost per piece are in the **same form**, so no second pass.
- Buttons: **Save and add next** (keeps Name, Company and Warehouses; clears Code, Desc, quantity, cost), **Save and close**, **Duplicate item**.
- Keyboard-first: Enter moves to the next field, Ctrl+Enter saves.
- If opening quantity is greater than 0 and opening cost is empty or 0, show a warning ("profit on this stock will be overstated") and require a confirmation.

**Item list**

- One search box. Every typed word must match somewhere in name, company, code, desc or warehouse names (all words, any order, case-insensitive, partial words allowed).
- Filter chips for warehouses; filters for company, name, zero stock, low stock, archived.
- Columns: name, company, code, desc, warehouses, qty, average cost, stock value. Sorting by any column. Virtualized rows.
- Row actions: edit, archive, history (stock movements), duplicate.

### 3.3 Suppliers and customers

| Field | Notes |
|---|---|
| Name | Required, unique case-insensitively within its type |
| Phone, address | Optional |
| Opening balance | Entered at go-live. Customers: amount the customer owes the shop. Suppliers: amount the shop owes the supplier. |
| Note | Optional |
| Archived | Parties with history are archived, not deleted |

- The **Walk-in Customer** is built in (D-25). It has no balance and every sale to it must be fully paid.
- **Customer balance** = opening balance + sales − payments received − returns credited + refunds paid out. A positive balance means the customer owes the shop; a negative balance means the shop holds an advance.
- **Supplier balance** = opening balance + purchases − payments made − purchase returns + refunds received. A positive balance means the shop owes the supplier.
- Party lists are sorted by most recent activity. Customers inactive for 30+ days with a balance due are grouped under "Inactive, balance due" (pattern from the chicken app).

### 3.4 Purchases (buying stock from suppliers)

Form: supplier, business date (default today, PKT), supplier invoice number (optional), note, lines (item, quantity, **unit cost typed here**), total, **amount paid now** (optional, creates a payment-out), save.

- Posting increases stock and recalculates stock value (section 4).
- A **quick-add item** button inside the purchase form lets the shopkeeper create a missing item without leaving the screen.
- The remaining unpaid amount goes to the supplier's khata.

### 3.5 Sales

Form: customer (default Walk-in), business date, lines, discount (bill-level), **amount received now**, save.

- Add a line by searching an item. The search result shows name, company, code, desc, warehouses, quantity and the last price this item sold at.
- Each line: quantity (cannot exceed quantity on hand), **unit selling price typed by the user** (no stored default price, D-09).
- The screen shows live **cost, profit per line and profit for the bill**. A line sold **below cost** is highlighted in red with a warning. It is a warning only, not a block.
- **Zero stock rule (D-10):** an item with quantity 0 is shown as "Out of stock" and cannot be added. If the shopkeeper believes the shelf has stock, the message offers **Add purchase** (opens a purchase pre-filled with that item) and **Fix stock** (opens a stock adjustment with reason "count correction").
- The stock check is repeated inside the database transaction at save time.
- Amount received now creates a payment-in linked to the sale. The rest goes to the customer's khata. Walk-in must pay in full.
- After saving: **Print A4**, **Save PDF**, **Copy as PNG** (for WhatsApp). The printed bill never shows cost or profit.

### 3.6 Payments

- **Payment in** from a customer, **payment out** to a supplier. Method: cash, bank, wallet (Easypaisa or JazzCash). Cheques are recorded as cash or bank (D-30).
- Optional link to a specific sale or purchase; otherwise it reduces the party's overall balance.
- **Refunds:** payment out to a customer (cash refund) or payment in from a supplier.
- Party **statement** (A4): opening balance, every document in a date range, running balance, closing balance.

### 3.7 Returns, voids and adjustments

- **Sale return:** pick the original sale, choose lines and quantities (cannot exceed sold minus already returned). Stock goes back at the original cost. The customer is credited, with an optional "refund in cash now" that creates a payment-out.
- **Purchase return:** pick the original purchase, choose lines and quantities. Stock goes out. The supplier is credited.
- **Void** (sale, purchase, payment, expense, return): requires a reason; creates reversing movements; the document stays visible, marked VOID, and keeps its number. A purchase void is refused if it would make any item's quantity negative.
- **Stock adjustment:** item, quantity change (plus or minus), reason (count correction, damaged, lost, other), note. Negative adjustments record a stock loss at average cost (D-22). A positive adjustment on an item with quantity 0 requires a unit cost. Extra reason **opening entry mistake** (D-41): corrects a mistyped opening quantity at the opening cost and never counts as profit or loss.

### 3.8 Expenses

Category (Rent, Electricity, Salary, Transport, Miscellaneous, plus user-defined), amount, method, date, note. Expenses reduce net profit and cash. Void instead of delete.

### 3.9 Daily ledger (day book)

Pick a date. The screen shows:

- Header totals: sales (count and amount), cash received, credit given, purchases, payments to suppliers, returns, expenses, **gross profit**, **net profit**.
- Cash by method (cash, bank, wallet): opening, money in, money out, closing.
- Chronological lists: sales (bill no, customer, total, received, profit), purchases, payments in, payments out, expenses, returns, adjustments.
- Optional **Close day**: shopkeeper types the counted cash; the app stores expected versus counted and the difference. This does not lock the day in v1.
- Backdated entries (business date earlier than today) are allowed with a confirmation message.

### 3.10 Reports and dashboard

Dashboard: today's sales, today's profit, cash in hand, total receivables, total payables, stock value, low-stock count.

Reports (all with date range where relevant, print A4, export to Excel):

- Sales (by date, customer, item, company), purchases (by supplier, date)
- **Profit** by item, company, name, customer, day, month
- Stock list with valuation (filter by warehouse, company, zero stock, low stock)
- Dead stock (no sale in N days)
- Receivables ageing (0-30, 31-60, 61-90, 90+ days; payments applied to the oldest sales first), payables list
- Expense summary; profit and loss for any period
- Items with missing cost (opening stock entered at cost 0)

### 3.11 Bills and document numbers

- Sale bill (A4): shop header (name, address, phone from Settings), bill number, date, customer, table (serial, item label `Name - Company - Code`, quantity, price, amount), subtotal, discount, total, received, **previous balance, this bill, paid, new balance**, footer text.
- Bills reproduce the item label **as it was when sold** (a snapshot is stored on each line), so later edits to item names never change old bills.
- Numbers (D-27): `SL-000001` sales, `PU-000001` purchases, `RC-000001` payments in, `PV-000001` payments out, `SR-` sale returns, `PR-` purchase returns, `EX-` expenses, `AD-` adjustments. Never reused.
- Dates use PKT. Every document stores a **business date** (`YYYY-MM-DD`, editable) and a **created timestamp** (epoch milliseconds).

### 3.12 Settings, security and backup

- **Start-up password**: required only when the app is freshly started (not after minimizing or switching windows). Settings has change-password with current, new and confirm fields. A **recovery code** is shown once at first setup (D-24).
- **Backups:** automatic on app close and once a day, to two folders chosen in Settings (OneDrive and USB, D-33). Keep the last 30 daily files plus one per month. Manual "Backup now" and "Restore from backup" (the app first takes a safety backup of the current database). File names carry date and time (`khata-YYYY-MM-DD_HHmmss.db`); all files of the latest 30 backup days are kept, plus the last of each older month (D-43).
- **Business profile:** shop name, address, phone, bill footer text, opening cash per method, go-live date.
- Only **one running instance** of the app is allowed (prevents two copies opening the same database).

---

## 4. Business rules and formulas

These rules are the heart of the app. Each one must have unit tests.

### 4.1 Money and time

- Store money as **integer paisa** (Rs. 1 = 100 paisa). Never use floats for money.
- Inputs accept up to 2 decimals. The UI shows whole rupees when paisa is `00`, otherwise 2 decimals. Report totals are rounded to whole rupees for display only.
- Rounding in proportional calculations: round half up, on integers.
- Quantities are positive integers (per piece).
- Pakistan time is a fixed UTC+5. A `pakistanNow()` helper produces all timestamps and business dates.

### 4.2 Moving weighted average cost (value-based)

Each item stores **quantity Q** and **stock value V** (integer paisa). Average cost shown to the user is V / Q. Using value instead of a stored average removes rounding drift.

| Event | Quantity | Stock value |
|---|---|---|
| Opening stock (q at unit cost c) | Q += q | V += q x c |
| Purchase (q at unit cost c) | Q += q | V += q x c |
| Sale of q pieces | Q -= q | cogs = round(V x q / Q) taken **before** the update; V -= cogs |
| Sale return of r pieces from a sale line | Q += r | V += proportional share of that line's stored cogs: round(line_cogs x r / line_qty) |
| Purchase return or purchase void of r pieces at unit cost c | Q -= r | V -= r x c (clamped at 0 if needed; if Q becomes 0 then V = 0) |
| Negative adjustment of q pieces | Q -= q | loss = round(V x q / Q); V -= loss |
| Positive adjustment of q pieces | Q += q | V += q x (unit cost typed, or current average V / Q rounded when Q > 0) |

Invariants: Q >= 0 always. When Q is 0 then V is 0. When the last piece is sold, the rounding remainder is absorbed (cogs = remaining V).

### 4.3 Profit

- Sale line **cogs** is stored on the sale line when it is posted (the cost snapshot). It never changes later.
- **Line profit** = line total - line cogs.
- **Bill profit** = (subtotal - discount) - sum of line cogs.
- **Gross profit (period)** = net sales - COGS, where net sales = posted sales totals - sale-return values, and COGS = sale cogs - returned cogs.
- **Stock loss (period)** = sum of negative adjustments (valued at the time).
- **Net profit** = gross profit - stock loss - expenses.
- Profit is recognised when the sale is posted, whether or not cash was received (accrual basis). Receivables and payables are shown separately.
- Profit is **never** calculated as sales minus purchases.
- **Inventory valuation** = sum of all item stock values.

### 4.4 Worked example (use as a unit test)

1. Purchase 10 pieces at Rs. 100: Q = 10, V = 1,000 (average 100).
2. Purchase 10 pieces at Rs. 120: Q = 20, V = 2,200 (average 110).
3. Sale of 5 pieces at Rs. 150: revenue 750. cogs = round(2,200 x 5 / 20) = 550. Profit = 200. Now Q = 15, V = 1,650 (average 110).
4. Customer returns 2 of those pieces: refund value = 2 x 150 = 300 (less proportional bill discount, if any). Returned cogs = round(550 x 2 / 5) = 220. Now Q = 17, V = 1,870. Profit of that sale becomes (750 - 300) - (550 - 220) = 120.
5. Try to sell 18 pieces: blocked (only 17 on hand).

### 4.5 Return value with a bill-level discount

Refund for a returned line = round(quantity returned x unit price x (bill total / bill subtotal)). So the customer is refunded what they actually paid per piece.

### 4.6 Customer and supplier ledgers

Ledger entries are derived from documents (never typed separately):

- Customer: opening (+), sale total (+), payment in (-), sale return credit (-), payment out to customer (+). Voided documents are excluded.
- Supplier: opening (+), purchase total (+), payment out (-), purchase return credit (-), payment in from supplier (+).

### 4.7 Cash

For each method: cash balance = opening + payments in - payments out - expenses paid by that method. "Cash in hand" is the cash method balance.

Transfers and owner money (D-59) also count: each place gains what is moved into it and loses what is moved out. They never enter profit and loss.

### 4.8 Immutability, voids and ordering

- A posted document is never edited. Void and re-enter.
- Voiding **reverses** the stock and ledger effect using the same formulas in reverse (for a sale void, stock returns at the stored cogs).
- Costing follows **posting order** (D-20). A backdated purchase affects the average from the moment it is posted, not from its business date.
- Document numbers are consumed even if a document is later voided.

### 4.9 Integrity checks (run in tests and in a hidden "Verify data" command)

1. For every item: Q = sum of its stock movement quantities, and V = sum of its movement values.
2. No item has Q < 0.
3. For every party: balance = opening + sum of ledger effects.
4. Daily totals equal the sum of the underlying documents.
5. Voiding a document and re-posting an identical one yields the same final stock state as never having made the mistake.

---

## 5. Technical architecture

### 5.1 Technology stack, with reasons and rejected alternatives

Use the current stable release of each tool at project start (Electron was in its 45.x line in December 2026). Pin exact versions. Re-verify before installing.

| Layer | Choice | Why | Alternatives considered, and why not |
|---|---|---|---|
| Desktop shell | **Electron** | Reuses proven pieces from the chicken app (database layer, backup logic, bill-to-PNG, installer pipeline). One language end to end. Chromium renders bills the same everywhere. Windows 10/11 is fully supported. | **Tauri:** much smaller installer, but needs a Rust backend and gives no code reuse; size is irrelevant on one laptop. **Python + PySide6:** the real runner-up given the developer's Python skills, but packaged Python apps can trigger antivirus warnings and polished tables and bills are slower to build. **.NET WPF/WinUI:** excellent on Windows, but a new ecosystem. **Flutter desktop:** thinner table and printing ecosystem. **FastAPI plus browser:** needs a background server and an open tab, fragile for a shopkeeper. |
| Language | **TypeScript (strict)** | Shared types between main process and screens; money-logic mistakes fail at compile time. | Plain JavaScript: no safety net. |
| UI framework | **React + Vite** (via electron-vite) | Largest ecosystem for tables and forms; fast builds; the developer already knows React. | Vue, Svelte, Angular: fine, but no advantage here and fewer ready-made table and form libraries. |
| Styling and components | **Tailwind CSS + shadcn/ui** (Radix primitives) | Keyboard-friendly dialogs and searchable dropdowns, which matter for fast entry. Components live in the repo, so no framework lock-in. | MUI, Ant Design, Mantine: capable but heavier and harder to restyle for A4 bills. |
| Large lists | **TanStack Table + TanStack Virtual** | Ledgers grow to tens of thousands of rows; virtualization keeps scrolling smooth. | AG Grid, MUI DataGrid: the useful features are behind paid tiers. |
| Forms and validation | **React Hook Form + Zod** | Fast forms. The same Zod schemas validate again in the main process, so bad data never reaches the database. | Formik (slower, less maintained), Yup (weaker TypeScript inference). |
| Client state | **TanStack Query** (data over IPC) + **Zustand** (in-progress bill drafts) | Query refreshes lists after each save; Zustand holds the half-built sale or purchase. | Redux Toolkit: too much ceremony for one-user local data. |
| Database | **SQLite via better-sqlite3** | Real transactions and constraints in a single file; synchronous and fast; already proven in the chicken app. | PostgreSQL or MySQL need a server process (overkill). IndexedDB, JSON or Excel files lack relational integrity. sql.js needs manual persistence. node:sqlite is newer; stay with the proven driver. |
| Data access | **Hand-written SQL in repository modules**, numbered `.sql` migrations tracked with `PRAGMA user_version` | Stock and costing updates are exact transactions; explicit SQL keeps them auditable. | **Drizzle:** its 1.0 line was still a release candidate when this was written; revisit once final. **Prisma:** ships engine binaries that complicate Electron packaging. **TypeORM:** heavy. **Knex/Kysely:** acceptable, but add little for a schema this size. |
| Money | **Integer paisa** with a small helper module | No float drift; average cost is fractional so floats would corrupt profit. | REAL columns; decimal.js; dinero.js (more than needed). |
| Bills and PDFs | **Electron print APIs**: render HTML/CSS in a hidden window, then `printToPDF` or `print` (A4), or `capturePage` to PNG for the clipboard | Design a bill once in HTML/CSS; same layout for print, PDF and WhatsApp image. | pdfmake or jsPDF (a second layout engine), Puppeteer (a second Chromium, redundant), ESC/POS (thermal is out of scope). |
| Search | **SQL multi-word substring match** over a maintained `search_text` column | 1,000 to 5,000 items; exact and predictable. | FTS5, Fuse.js, Meilisearch, Elasticsearch: extra moving parts without benefit at this size. Add fuzzy search later if typos become a problem. |
| Excel export | **ExcelJS** | Simple, no native dependency. | SheetJS (more awkward packaging and licensing). No import feature in v1. |
| Dates | **date-fns** plus a fixed UTC+5 helper | Small and tree-shakeable. | Moment (legacy), Luxon, Day.js, Temporal polyfill. |
| App lock | **Node `crypto.scrypt`** (built in) | No native module to compile. | bcrypt, argon2 (native modules). |
| Tests | **Vitest** (units, plus **fast-check** property tests) and **Playwright** (Electron end-to-end) | Fast tests against an in-memory SQLite; random sequences of documents prove the invariants. | Jest (more setup for modern TypeScript), Cypress (cannot drive Electron). |
| Packaging and CI | **electron-builder** (NSIS installer) + **GitHub Actions** (windows-latest) | Repeatable installer builds; the developer already uses this flow. | Electron Forge (also fine, little to gain). |
| Logging | **electron-log** to a local file | Lets the developer diagnose problems at the shop without telemetry. | Sentry (needs internet). |
| Lint and format | ESLint + Prettier | Standard. | Biome (also fine). |

### 5.2 Process architecture and Electron security

- **Main process (Node):** owns the database, all business logic, printing, backups, the lock check. Nothing else touches the database.
- **Preload script:** exposes one small, typed API object through `contextBridge`.
- **Renderer (React):** screens only. It calls the typed API and never imports Node or SQLite.
- Window settings: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Strict Content-Security-Policy. No remote content. Block navigation and new windows. Allow **one app instance** only (`app.requestSingleInstanceLock()`).
- Every IPC call is validated with a Zod schema in the main process. Every write runs in a single `db.transaction(...)`; any thrown error rolls everything back.
- All business rules live in **service modules** in the main process, not in React. The UI never calculates stock or profit that gets saved.

### 5.3 Data integrity strategy

- Database file in the local app-data folder (`app.getPath('userData')`). Settings: `PRAGMA foreign_keys = ON`, `journal_mode = WAL`, `synchronous = FULL` (durable across power cuts), `busy_timeout` set.
- **Backups** use better-sqlite3's online backup API (not a raw file copy of a live database) and are checked with `PRAGMA integrity_check`.
- **Migrations** run at start-up. The app first writes a backup copy, then applies pending `.sql` files inside a transaction, and records the version in `user_version`. If a migration fails, the app restores the copy and shows an error.
- Cached columns (item quantity and value, party balances if cached) are updated only inside the same transaction that writes the movement or document. Stock movements are append-only and are the source of truth.
- Item labels are snapshotted into document lines.

### 5.4 Database schema (draft v1, SQLite)

This is the starting point for migration `0001_init.sql`. Adjust as phases require. All money columns are integer paisa. Timestamps are epoch milliseconds in PKT-derived UTC. `business_date` is `YYYY-MM-DD`.

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE counters (name TEXT PRIMARY KEY, next_value INTEGER NOT NULL);

-- Masters
CREATE TABLE item_names (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at INTEGER NOT NULL);
CREATE TABLE companies (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at INTEGER NOT NULL);
CREATE TABLE warehouses (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  archived INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE expense_categories (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, archived INTEGER NOT NULL DEFAULT 0);

-- Items
CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  name_id INTEGER NOT NULL REFERENCES item_names(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  code TEXT NOT NULL COLLATE NOCASE,
  description TEXT,
  qty_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (qty_on_hand >= 0),
  stock_value_paisa INTEGER NOT NULL DEFAULT 0 CHECK (stock_value_paisa >= 0),
  reorder_level INTEGER CHECK (reorder_level IS NULL OR reorder_level >= 0),
  search_text TEXT NOT NULL,                 -- lower-cased name company code desc warehouse names
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE (name_id, company_id, code),
  CHECK (qty_on_hand > 0 OR stock_value_paisa = 0)
);
CREATE TABLE item_warehouses (
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
  PRIMARY KEY (item_id, warehouse_id)
);                                           -- "at least one" enforced in the service layer (and tested)
CREATE INDEX idx_item_wh_wh ON item_warehouses(warehouse_id);

-- Parties
CREATE TABLE suppliers (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, phone TEXT, address TEXT,
  opening_balance_paisa INTEGER NOT NULL DEFAULT 0, note TEXT,
  archived INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE customers (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, phone TEXT, address TEXT,
  opening_balance_paisa INTEGER NOT NULL DEFAULT 0, note TEXT,
  is_walk_in INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);

-- Purchases
CREATE TABLE purchases (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  business_date TEXT NOT NULL, supplier_invoice_no TEXT,
  total_paisa INTEGER NOT NULL CHECK (total_paisa >= 0), note TEXT,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  voided_at INTEGER, void_reason TEXT, created_at INTEGER NOT NULL);
CREATE TABLE purchase_lines (
  id INTEGER PRIMARY KEY, purchase_id INTEGER NOT NULL REFERENCES purchases(id),
  item_id INTEGER NOT NULL REFERENCES items(id), label_snapshot TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_cost_paisa INTEGER NOT NULL CHECK (unit_cost_paisa >= 0),
  line_total_paisa INTEGER NOT NULL, returned_qty INTEGER NOT NULL DEFAULT 0);

-- Sales
CREATE TABLE sales (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  business_date TEXT NOT NULL,
  subtotal_paisa INTEGER NOT NULL CHECK (subtotal_paisa >= 0),
  discount_paisa INTEGER NOT NULL DEFAULT 0 CHECK (discount_paisa >= 0),
  total_paisa INTEGER NOT NULL CHECK (total_paisa >= 0),
  cogs_paisa INTEGER NOT NULL, note TEXT,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  voided_at INTEGER, void_reason TEXT, created_at INTEGER NOT NULL,
  CHECK (total_paisa = subtotal_paisa - discount_paisa));
CREATE TABLE sale_lines (
  id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES sales(id),
  item_id INTEGER NOT NULL REFERENCES items(id), label_snapshot TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price_paisa INTEGER NOT NULL CHECK (unit_price_paisa >= 0),
  line_total_paisa INTEGER NOT NULL,
  cogs_paisa INTEGER NOT NULL,               -- cost snapshot taken at posting
  returned_qty INTEGER NOT NULL DEFAULT 0, returned_cogs_paisa INTEGER NOT NULL DEFAULT 0);

-- Payments (in = received, out = paid)
CREATE TABLE payments (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE,
  direction TEXT NOT NULL CHECK (direction IN ('in','out')),
  customer_id INTEGER REFERENCES customers(id), supplier_id INTEGER REFERENCES suppliers(id),
  amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
  method TEXT NOT NULL CHECK (method IN ('cash','bank','wallet')),
  business_date TEXT NOT NULL,
  sale_id INTEGER REFERENCES sales(id), purchase_id INTEGER REFERENCES purchases(id),
  note TEXT, status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  voided_at INTEGER, void_reason TEXT, created_at INTEGER NOT NULL,
  CHECK ((customer_id IS NULL) <> (supplier_id IS NULL)));

-- Returns
CREATE TABLE sale_returns (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE, sale_id INTEGER NOT NULL REFERENCES sales(id),
  business_date TEXT NOT NULL, total_paisa INTEGER NOT NULL, cogs_paisa INTEGER NOT NULL, note TEXT,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  voided_at INTEGER, void_reason TEXT, created_at INTEGER NOT NULL);
CREATE TABLE sale_return_lines (
  id INTEGER PRIMARY KEY, sale_return_id INTEGER NOT NULL REFERENCES sale_returns(id),
  sale_line_id INTEGER NOT NULL REFERENCES sale_lines(id), item_id INTEGER NOT NULL REFERENCES items(id),
  qty INTEGER NOT NULL CHECK (qty > 0), value_paisa INTEGER NOT NULL, cogs_paisa INTEGER NOT NULL);
CREATE TABLE purchase_returns (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE, purchase_id INTEGER NOT NULL REFERENCES purchases(id),
  business_date TEXT NOT NULL, total_paisa INTEGER NOT NULL, note TEXT,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  voided_at INTEGER, void_reason TEXT, created_at INTEGER NOT NULL);
CREATE TABLE purchase_return_lines (
  id INTEGER PRIMARY KEY, purchase_return_id INTEGER NOT NULL REFERENCES purchase_returns(id),
  purchase_line_id INTEGER NOT NULL REFERENCES purchase_lines(id), item_id INTEGER NOT NULL REFERENCES items(id),
  qty INTEGER NOT NULL CHECK (qty > 0), unit_cost_paisa INTEGER NOT NULL, value_paisa INTEGER NOT NULL);

-- Adjustments, expenses
CREATE TABLE stock_adjustments (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE, item_id INTEGER NOT NULL REFERENCES items(id),
  qty_delta INTEGER NOT NULL CHECK (qty_delta <> 0), value_delta_paisa INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('count_correction','damaged','lost','other')),
  note TEXT, business_date TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE expenses (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE, category_id INTEGER NOT NULL REFERENCES expense_categories(id),
  amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
  method TEXT NOT NULL CHECK (method IN ('cash','bank','wallet')),
  business_date TEXT NOT NULL, note TEXT,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  voided_at INTEGER, void_reason TEXT, created_at INTEGER NOT NULL);

-- Append-only audit trail of stock
CREATE TABLE stock_movements (
  id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES items(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN
    ('opening','purchase','purchase_void','purchase_return','sale','sale_void','sale_return','adjustment')),
  qty_delta INTEGER NOT NULL, value_delta_paisa INTEGER NOT NULL,
  ref_table TEXT, ref_id INTEGER, created_at INTEGER NOT NULL);
CREATE INDEX idx_mov_item ON stock_movements(item_id);

-- Day close and audit
CREATE TABLE day_closings (
  business_date TEXT PRIMARY KEY, expected_cash_paisa INTEGER NOT NULL,
  counted_cash_paisa INTEGER NOT NULL, note TEXT, closed_at INTEGER NOT NULL);
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, action TEXT NOT NULL, entity TEXT, entity_id INTEGER, details TEXT);

-- Indexes for the hot paths
CREATE INDEX idx_sales_date ON sales(business_date);
CREATE INDEX idx_sales_cust ON sales(customer_id);
CREATE INDEX idx_sale_lines_item ON sale_lines(item_id);
CREATE INDEX idx_sale_lines_sale ON sale_lines(sale_id);
CREATE INDEX idx_purch_date ON purchases(business_date);
CREATE INDEX idx_purch_supp ON purchases(supplier_id);
CREATE INDEX idx_pay_date ON payments(business_date);
CREATE INDEX idx_pay_cust ON payments(customer_id);
CREATE INDEX idx_pay_supp ON payments(supplier_id);
CREATE INDEX idx_exp_date ON expenses(business_date);
```

Settings keys (in `settings`): `business_name`, `business_address`, `business_phone`, `bill_footer`, `go_live_date`, `opening_cash_cash`, `opening_cash_bank`, `opening_cash_wallet`, `password_hash`, `password_salt`, `recovery_hash`, `backup_folder`, `backup_folder_2`.

Party ledgers and daily totals are **SQL views or queries** over these tables (not stored copies), except where a cache is proven necessary by measurement.

### 5.5 Folder structure (electron-vite layout)

```
auto-parts-khata/
  package.json
  electron.vite.config.ts
  electron-builder.yml
  tsconfig.json  tsconfig.node.json  tsconfig.web.json
  .github/workflows/build.yml
  docs/                         <- this roadmap, decisions, changelog
  resources/                    <- app icon
  src/
    shared/                     <- used by main, preload and renderer
      schemas/                  <- Zod schemas for every IPC payload
      types.ts  channels.ts  money.ts  constants.ts
    main/
      index.ts                  <- app lifecycle, single-instance lock, window
      db/
        connection.ts  migrate.ts
        migrations/0001_init.sql ...
        repositories/           <- items, parties, purchases, sales, payments, ...
      services/                 <- ALL business rules
        costing.ts  stock.ts  purchases.ts  sales.ts  payments.ts
        returns.ts  adjustments.ts  expenses.ts  ledger.ts  reports.ts
        backup.ts  auth.ts  printing.ts  numbering.ts  verify.ts
      ipc/register.ts           <- binds channels to services with Zod validation
      utils/time.ts  utils/logger.ts
    preload/index.ts            <- contextBridge API
    renderer/
      main.tsx  App.tsx  routes/
      features/                 <- items, suppliers, customers, purchases, sales,
                                   payments, returns, adjustments, expenses,
                                   ledger, reports, settings, lock
      components/ui/            <- shadcn components
      components/print/         <- A4 bill, statement and report templates
      lib/  store/
  tests/
    unit/  property/  e2e/  fixtures/
```

### 5.6 IPC command catalogue (names are indicative)

| Area | Commands |
|---|---|
| auth | `auth.status`, `auth.setPassword`, `auth.unlock`, `auth.changePassword`, `auth.recover` |
| settings | `settings.get`, `settings.set`, `settings.openingBalances` |
| masters | `warehouses.*`, `itemNames.*`, `companies.*`, `expenseCategories.*` (list, create, rename, archive) |
| items | `items.search`, `items.get`, `items.create`, `items.update`, `items.archive`, `items.duplicate`, `items.movements` |
| parties | `customers.*`, `suppliers.*` (list, get, create, update, archive), `parties.statement` |
| purchases | `purchases.create`, `purchases.get`, `purchases.list`, `purchases.void` |
| sales | `sales.create`, `sales.get`, `sales.list`, `sales.void` |
| payments | `payments.create`, `payments.list`, `payments.void` |
| returns | `saleReturns.create/void`, `purchaseReturns.create/void` |
| adjustments | `adjustments.create`, `adjustments.list` |
| expenses | `expenses.create`, `expenses.list`, `expenses.void` |
| ledger | `ledger.day`, `ledger.closeDay`, `ledger.cashSummary` |
| reports | `reports.stock`, `reports.sales`, `reports.profit`, `reports.ageing`, `reports.deadStock`, `reports.profitAndLoss`, `reports.missingCost`, `reports.exportXlsx` |
| print | `print.saleBill`, `print.statement`, `print.report`, `print.toPdf`, `print.toPngClipboard` |
| backup | `backup.now`, `backup.list`, `backup.restore`, `backup.verify` |
| system | `system.verifyData`, `system.appInfo` |

### 5.7 Engineering standards

- TypeScript `strict: true`; no `any`; no non-null assertions on database results.
- No floating-point arithmetic on money or quantities. Use the shared money helpers.
- Services take validated input and return typed results or typed errors (error codes such as `OUT_OF_STOCK`, `ITEM_DUPLICATE`, `VOID_WOULD_GO_NEGATIVE`). The UI maps codes to friendly messages.
- Every service function that writes is a transaction.
- Unit tests for every rule in section 4. A feature is not done until its tests pass.
- Conventional commits; one branch per phase; a changelog in `docs/`.
- No telemetry, no network calls. A test fails the build if the renderer attempts one.

---

## 6. Roadmap: 15 phases

**Effort estimates** are focused working days for one experienced developer. Calendar time is about double if the developer works part-time. Total: roughly **63 to 81 working days**.

### 6.1 Overview

| Phase | Name | Effort (days) | Milestone |
|---|---|---|---|
| 1 | Requirements lock and client validation | 2-3 | |
| 2 | Project scaffolding and engineering foundation | 2-3 | |
| 3 | Database layer and domain engine (no UI) | 7-9 | |
| 4 | App shell, lock screen, settings, backup v1 | 3-4 | |
| 5 | Masters and Items module | 6-8 | |
| 6 | Suppliers and purchases | 5-6 | |
| 7 | Customers and sales (bill, profit, stock block) | 7-9 | **M1: stock-and-sales core usable** |
| 8 | Payments and party khata | 4-5 | |
| 9 | Daily ledger, expenses, profit and loss | 4-5 | **M2: full khata and profit** |
| 10 | Returns, voids and stock adjustments | 6-7 | |
| 11 | Reports, dashboard, Excel export | 5-6 | |
| 12 | Hardening: backup, migrations, power cuts, performance | 3-4 | |
| 13 | Testing and user acceptance | 6-8 | **M3: release candidate** |
| 14 | Packaging, installation and go-live | 3-4 (plus client data entry) | **M4: live in the shop** |
| 15 | Support, feedback and version 1.1 | ongoing | |

**Dependencies:** phases run in order. Phase 3 (the engine) is the foundation of everything after it. Phases 6 and 7 can be built in either order after Phase 5, but both need Phase 3.

### Phase 1: Requirements lock and client validation

**Goal:** remove every uncertainty that could force a rewrite later.
**Effort:** 2-3 days.

**Tasks**
- [ ] Resolve the questions in section 11 (code uniqueness, shop header details, tax-invoice need, opening cash, expense categories).
- [ ] Record the laptop specification (RAM, free disk, Windows build) and the A4 printer model.
- [ ] Photograph sample pen-register pages (stock, a customer khata, a supplier khata) to confirm the data fits the model.
- [ ] Collect a **sample dataset**: about 30 real items (with companies, codes, warehouses, quantities, costs), 5 suppliers and 5 customers with balances. This becomes the test fixture.
- [ ] Mock up the A4 sale bill and a party statement; get the client's approval of the layout.
- [ ] Write 10 acceptance scenarios in plain language (for example "buy 10 bearings at 100, sell 3 at 150, see profit 150").
- [ ] Freeze version 1 scope in writing; move everything else to the backlog.

**Deliverables:** updated decision log with no OPEN items, sample dataset, approved bill mockup, acceptance scenarios.
**Done when:** the shopkeeper confirms the scope and bill layout, and the developer has no unanswered modelling question.

### Phase 2: Project scaffolding and engineering foundation

**Goal:** an empty but production-shaped app that builds, tests and packages on every commit.
**Effort:** 2-3 days.

**Tasks**
- [ ] Install Node LTS; create the Git repository; scaffold with electron-vite (React + TypeScript).
- [ ] Configure TypeScript strict mode, ESLint, Prettier, path aliases for `src/shared`.
- [ ] Add Tailwind CSS and shadcn/ui; create the base layout components.
- [ ] Add better-sqlite3 and confirm it **rebuilds against Electron** (use electron-builder's app-deps step).
- [ ] Secure window defaults, single-instance lock, strict CSP (section 5.2).
- [ ] Typed IPC skeleton with one `system.ping` command validated by Zod.
- [ ] Vitest and one Playwright Electron smoke test; electron-log.
- [ ] GitHub Actions workflow on `windows-latest`: install, lint, test, build installer, upload artifact.

**Deliverables:** repository with CI; a hello-world installer.
**Done when:** CI is green; the installer installs and starts on a clean Windows 10/11 machine; the packaged app loads SQLite and answers `system.ping`; no network requests are made.
**Risk:** native-module rebuild failures. Fix them now, not in Phase 14.

### Phase 3: Database layer and domain engine (no UI)

**Goal:** every business rule from section 4 working and proven by tests, before any screen exists.
**Effort:** 7-9 days. This is the most important phase.

**Tasks**
- [ ] Connection module with the pragmas from section 5.3.
- [ ] Migration runner: numbered SQL files, `user_version`, backup before migrating, rollback on failure.
- [ ] Migration `0001_init.sql` from section 5.4.
- [ ] Helpers: money (parse, format, proportional rounding), PKT time, document numbering (transactional counters).
- [ ] Repositories for each table.
- [ ] Services: costing, stock movements, purchases, sales (with the in-transaction stock check), payments, sale and purchase returns, adjustments, expenses, void logic for each document type.
- [ ] Ledger queries: party balance and statement; daily totals; cash by method.
- [ ] `verify` service implementing the integrity checks in section 4.9.
- [ ] Unit tests: every formula, the worked example in 4.4, every error code.
- [ ] Property tests (fast-check): random sequences of purchases, sales, returns, voids, adjustments; after each sequence all invariants must hold.
- [ ] A small script that loads the sample dataset from Phase 1 and prints balances and profit.

**Deliverables:** headless engine, a test suite, a fixture loader.
**Done when:**
- The worked example passes exactly.
- The invariants hold across at least 10,000 random sequences.
- Selling more than on hand is rejected inside the transaction.
- Void then re-post gives the same final state as the correct entry.
- The migration runs from an empty database and from a previous schema version in a test.

**Risk:** rounding edge cases (last piece sold, returns after partial sales). Add a test for each one you find.

### Phase 4: App shell, lock screen, settings, backup v1

**Goal:** a safe, navigable application frame.
**Effort:** 3-4 days.

**Tasks**
- [ ] Main layout: sidebar (Dashboard, Sales, Purchases, Items, Customers, Suppliers, Payments, Expenses, Daily Ledger, Reports, Settings), top bar, global search shortcut.
- [ ] Routing, keyboard shortcuts, toasts, error boundary, friendly error-code messages.
- [ ] **First-run wizard:** business profile, password, **recovery code** (shown once), backup folder, opening cash by method, go-live date.
- [ ] **Lock screen** at start-up only (not on minimize or window switch); change-password form (current, new, confirm); recovery-code reset.
- [ ] Backups: manual, automatic on close and daily, rotation (30 daily plus monthly), backup list, restore with safety copy, integrity check after each backup.
- [ ] Settings screens for business details and bill footer text.

**Done when:** first run completes; a wrong password is rejected; relaunch asks for the password but minimizing does not; a backup file opens as a valid database and passes `integrity_check`; restore works; the recovery code resets the password.

### Phase 5: Masters and Items module

**Goal:** the shopkeeper can enter and find all 1,000 items quickly.
**Effort:** 6-8 days.

**Tasks**
- [ ] Management screens for warehouses, item names, companies (create, rename, archive).
- [ ] Item entry form (section 3.2): create-on-type dropdowns, multi-select warehouses, opening quantity and cost, **Save and add next**, **Duplicate**, keyboard flow.
- [ ] Opening stock posts an `opening` movement and sets stock value.
- [ ] Item list: search box, warehouse chips, filters, sortable virtualized table, row actions.
- [ ] Edit item (including changing warehouses, always at least one), archive and unarchive.
- [ ] Item history screen (movements).
- [ ] `search_text` maintenance on every change to an item, its warehouses, or a renamed name, company or warehouse.
- [ ] Low-stock list and "missing cost" flag.
- [ ] Performance test with 5,000 generated items.

**Done when:**
- 50 sample items can be entered by keyboard in under 15 minutes (timed with the real shopkeeper or a stand-in).
- A duplicate (name, company, code) is rejected case-insensitively with a clear message.
- An item cannot be saved without a warehouse.
- Search returns in under 100 ms on 5,000 items.
- Quantity shown equals the sum of movements.

### Phase 6: Suppliers and purchases

**Goal:** stock can be bought and the supplier khata is correct.
**Effort:** 5-6 days.

**Tasks**
- [ ] Supplier list and form (opening balance, archive).
- [ ] Purchase form with a line grid, item search, **quick-add item**, running total, amount paid now, validation, keyboard flow.
- [ ] Purchase detail, list and filters (date, supplier, text).
- [ ] Void purchase with the "would go negative" guard.
- [ ] Supplier khata view with running balance.
- [ ] Optional A4 purchase voucher.

**Done when:** purchases update quantity and value exactly as in section 4.2; "paid now" creates a linked payment; the supplier balance matches the ledger; a void restores the previous state or is refused with a clear reason.

### Phase 7: Customers and sales

**Goal:** the core daily workflow: sell, print, profit, with stock protection. **Milestone M1.**
**Effort:** 7-9 days. **Built; see Part A for what is not yet verified.**

**Tasks**
- [x] Customer list and form (opening balance, archive); Walk-in Customer seeded.
- [x] Sale form: item search showing quantity and last sold price; quantity guard; typed price; live cost and profit per line and per bill; **below-cost warning**; bill discount; amount received now; Walk-in must pay in full.
- [x] **Zero-stock block** with **Add purchase** and **Fix stock** shortcuts (D-23). Build a minimal Fix stock dialog now (item, new quantity change, reason, optional cost) on top of the Phase 3 adjustment service; Phase 10 adds the full adjustments screen.
- [x] Save and post; stock check repeated in the transaction.
- [x] A4 bill template (section 3.11) with previous balance, this bill, paid and new balance; print, save as PDF, copy as PNG.
- [x] Sale list, detail, void.
- [x] Customer khata view.

**Done when:**
- Two simultaneously open drafts cannot oversell the same item.
- The profit shown on screen equals the stored profit.
- A long bill paginates correctly with the header repeated.
- The PNG pastes into WhatsApp Web.
- Voiding a sale restores stock exactly.
- The shopkeeper can make a 5-line sale in under a minute.

### Phase 8: Payments and party khata

**Goal:** money in and out, correct balances, printable statements.
**Effort:** 4-5 days. **Done.**

**Tasks**
- [x] Payment-in and payment-out forms (party, amount, method, date, note).
- [x] Refund flows (payment out to customer, payment in from supplier).
- [x] Void payment.
- [x] Party statement for a date range (A4, PDF, PNG) with running balance.
- [x] Party lists with current balance; customer list sorted by recency with an "Inactive, balance due" group.
- [x] Summary totals: total receivable, total payable.

**Done when:** every party balance equals opening plus the ledger sum; a statement's closing balance equals the party balance; voiding a payment changes balances correctly.

### Phase 9: Daily ledger, expenses, profit and loss

**Goal:** the owner sees each day's money and profit on one screen. **Milestone M2.**
**Effort:** 4-5 days. **Built.**

**Tasks**
- [x] Expense categories and expense form; list; void.
- [x] Daily ledger screen (section 3.9): totals, cash by method, chronological lists.
- [x] Close day (expected versus counted cash, difference stored).
- [x] Backdated-entry confirmation.
- [x] Profit and loss service (section 4.3) for a day, month or custom range, with a stock-loss line.
- [x] Dashboard v1: today's sales, profit, cash, receivables, payables.

**Done when:** daily totals reconcile with underlying documents in an automated test; the P&L worked example matches; net profit equals gross profit minus stock loss minus expenses; cash in hand matches opening plus movements.

### Phase 10: Returns, voids and stock adjustments

**Goal:** every real-world mistake and exception has a clean, auditable path.
**Effort:** 6-7 days.

**Tasks**
- [x] Sale return form (choose sale, lines, quantities; quantity capped at sold minus already returned); credit to the customer; optional "refund cash now".
- [x] Purchase return form with the same structure for suppliers.
- [x] Stock adjustments screen (list, filters, history per item) and finish the **Fix stock** dialog started in Phase 7 (reasons, cost required for positive adjustments at zero quantity).
- [x] Make void flows consistent across all document types (reason required, reversal movements, VOID marking).
- [x] Edge cases: bill discount proportion on returns; returns after partial payment; return of a line whose item was later archived; voiding a return.
- [x] Extend property tests to include returns and adjustments.

**Done when:** worked example step 4 passes; return then void-return round-trips to the exact prior state; the property tests including returns and adjustments pass 10,000 sequences; negative adjustments appear as stock loss in the P&L.

### Phase 11: Reports, dashboard and Excel export

**Goal:** the reports in section 3.10, correct, printable and exportable.
**Effort:** 5-6 days.

**Tasks**
- [ ] Reports: sales, purchases, profit (by item, company, name, customer, day, month), stock with valuation, dead stock, receivables ageing (payments applied to the oldest sales first), payables, expense summary, profit and loss, items with missing cost.
- [ ] Shared filter components (date range, warehouse, company, party).
- [ ] A4 print template for tabular reports; export to Excel with ExcelJS.
- [ ] Full dashboard (section 3.10), including the low-stock count.
- [ ] Performance work on a generated dataset of about three years of activity (for example 100,000 sale lines).

**Done when:** every report total equals the sum of the underlying documents (automated); exported Excel files open with correct numbers and formats; each report returns in under 1 second on the generated dataset.

### Phase 12: Hardening

**Goal:** the app survives bad days: power cuts, disk problems, upgrades, mistakes.
**Effort:** 3-4 days.

**Tasks**
- [ ] Crash and power-cut simulation: kill the process during writes many times; check integrity and invariants afterwards.
- [ ] Backup rotation, restore drill on a second machine, "Verify data" command exposed in Settings.
- [ ] Migration upgrade test from a database created by an older build.
- [ ] Handle disk full, missing backup folder and permission errors with clear messages.
- [ ] Double-submit prevention, unsaved-changes guard on forms.
- [ ] Error log screen (reads the electron-log file).
- [ ] Memory and CPU profiling on a 4 GB laptop; fix any list or search that stalls the UI for more than 200 ms.
- [ ] Review of the Electron security settings (section 5.2).

**Done when:** repeated forced kills never corrupt the database or break an invariant; a restore drill passes; the app stays responsive with 5,000 items and 100,000 sale lines.

### Phase 13: Testing and user acceptance

**Goal:** prove it works on the real shop's workflows before it touches real money. **Milestone M3.**
**Effort:** 6-8 days.

**Tasks**
- [ ] Playwright end-to-end flows: first run, create master data, enter items, purchase, sale, return, payment, expense, day close, void, backup and restore, password change.
- [ ] Run a simulated three-month dataset through the engine and compare reports against an independent spreadsheet calculation of profit and stock.
- [ ] Hands-on session with the shopkeeper on his own laptop using the 10 scripted scenarios from Phase 1, without help.
- [ ] Bug triage, fixes, regression run.
- [ ] Basic accessibility and readability: tab order, font size, contrast.
- [ ] Write the user guide (screenshots, step by step) and a one-page cheat sheet in simple English.

**Done when:** no open critical or high bugs; the shopkeeper completes all scenarios; all invariants pass on the UAT dataset; the spreadsheet cross-check matches to the paisa.

### Phase 14: Packaging, installation and go-live

**Goal:** the app is installed and the shop starts using it for real. **Milestone M4.**
**Effort:** 3-4 days of development, plus the client's data entry time (section 8).

**Tasks**
- [ ] Version 1.0.0; icon; installer via electron-builder (NSIS), per-user install by default, desktop shortcut.
- [ ] Note for the client about the Windows SmartScreen warning that appears with an unsigned installer (or buy a code-signing certificate if the budget allows).
- [ ] Install on the shop laptop; configure the backup folder; take and restore a first backup on another PC.
- [ ] Execute the go-live plan in section 8 (order of data entry, parallel run, cutover).
- [ ] Training session (about 90 minutes) with the cheat sheet; agree how problems are reported.

**Done when:** the app runs on the real laptop; backups verified; opening balances and stock reconcile with the registers; the shopkeeper signs off.

### Phase 15: Support, feedback and version 1.1

**Goal:** keep the shop safe and decide what to build next.
**Effort:** ongoing; two weeks of closer support, then monthly.

**Tasks**
- [ ] Daily check-in during the first week; weekly during the first month.
- [ ] Verify a restore from the latest backup once in the first month.
- [ ] Collect bugs and requests; fix defects quickly in a 1.0.x patch.
- [ ] Review the first monthly profit and loss with the owner; check it against his own sense of the business.
- [ ] Schedule Electron and dependency security updates a few times a year.
- [ ] Prioritise the version 2 backlog (section 10).

**Done when:** 30 days of use with no data discrepancy, and a prioritised version 1.1 list.

---

## 7. Testing strategy

| Level | Tool | What it covers |
|---|---|---|
| Unit | Vitest | Money helpers, time helper, costing formulas, every service rule, every error code, the worked example (4.4) |
| Property-based | fast-check + Vitest | Random sequences of purchases, sales, returns, voids and adjustments; after each sequence all integrity checks in 4.9 must pass |
| Migration | Vitest | Empty database to latest; each older schema version to latest; failed migration restores the backup |
| Integration | Vitest + in-memory SQLite | Services against a real database, including transaction rollback on error |
| End to end | Playwright (Electron) | Full user flows on the packaged app |
| Reconciliation | Script + spreadsheet | A simulated three-month dataset; profit and stock compared with an independent spreadsheet calculation |
| Performance | Scripts | 5,000 items, 100,000 sale lines; search under 100 ms, reports under 1 s, UI stalls under 200 ms |
| Resilience | Script | Forced process kills during writes; integrity and invariants checked afterwards |
| User acceptance | Manual | The shopkeeper runs the 10 scripted scenarios on his laptop |

**Rule:** a bug in stock, profit or balance logic is fixed by first writing a failing test that reproduces it.

---

## 8. Go-live plan (moving from pen-registers)

Typing about 1,000 items at roughly 30 seconds each is **about 8 hours of work**. Plan three to four sessions, not one.

**Order of data entry**

1. Settings: shop details, bill footer, backup folder, password, go-live date.
2. Warehouses, then expense categories.
3. Suppliers, each with an **opening balance** copied from the register (what the shop owes).
4. Customers, each with an **opening balance** (what they owe).
5. **Items, shelf by shelf.** For each shelf, count the pieces and enter name, company, code, desc, warehouses, quantity, and the best-known purchase cost. The count doubles as a physical stock take.
6. Opening cash by method (cash, bank, wallet).
7. Run "Verify data" and the stock list report; compare totals with the register.

**Things to tell the shopkeeper**

- **Old stock has no exact cost.** He types the latest price he remembers. Profit on that old stock is approximate until it sells through. Profit on everything bought after go-live is exact. The "items with missing cost" report lists anything entered at cost 0.
- The first weeks will reveal counting mistakes. When the app says "out of stock" and the shelf has the item, use **Fix stock** (reason: count correction) rather than working around it.
- Negative stock corrections appear as stock loss in profit. That line is expected to be larger in the first month.

**Cutover**

1. Choose a clean cutover day, ideally the start of a week or month.
2. **Parallel run for one to two weeks:** record everything in both the registers and the app; compare the day's totals each evening.
3. When the totals match for several days, stop the registers (keep them for reference).
4. Review the first monthly profit and loss together with the owner.

---

## 9. Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| Data loss (disk failure, theft, accidental deletion) | Business-ending | Automatic backups to a folder outside the app data; tested restore; pre-migration backups; recovery drill in Phase 12 |
| Power cut during a write | Corrupt database | WAL mode with `synchronous = FULL`; kill-testing; recommend a small UPS |
| Wrong opening counts block real sales | Frustration, abandoned app | Fix stock shortcut (D-23); shelf-by-shelf counting; parallel run |
| Unknown cost of old stock | Approximate profit early on | Be explicit with the client; missing-cost report |
| Rounding drift in cost or profit | Distrust in numbers | Value-based costing (4.2); integer paisa; property tests |
| Forgotten start-up password | Locked out of his own data | Recovery code at first run; backups are not password protected so the developer can restore |
| Native module (better-sqlite3) fails in the packaged app | Late-stage blocker | Verify in Phase 2 with a real installer |
| Windows SmartScreen warning on an unsigned installer | Client worry | Explain beforehand; consider a code-signing certificate |
| Low-end laptop is slow | Poor experience | Virtualized lists; test on 4 GB RAM in Phase 12 |
| Scope creep (barcode, Urdu, multi-PC) | Delayed delivery | Frozen v1 scope (Phase 1); backlog in section 10 |
| Tax or FBR invoicing turns out to be mandatory | Compliance gap | Ask in Phase 1; treat as a separate project |
| Two copies of the app open at once | Conflicting writes | Single-instance lock |
| User error (voiding the wrong document) | Wrong numbers | Reason required; VOID stays visible; documents never deleted; audit log |

---

## 10. Backlog (version 2 and later)

- Excel or CSV import for items and parties
- Thermal receipt printing; barcode scanner support; shelf and barcode label printing
- Per-warehouse quantities and stock transfers (if tags prove insufficient)
- Price tiers (retail, mechanic, wholesale) and a default selling price
- Cheque tracking (received, deposited, cleared, bounced)
- Quotations and estimates; held (parked) sales
- Vehicle-compatibility data (make, model, years) searchable per item
- Supplier reorder sheets generated from the low-stock list
- Customer credit limits and WhatsApp reminder text for overdue balances
- Landed cost (freight and duty added to purchase cost)
- Database encryption at rest
- Automatic updates
- Multi-user with roles, or a second PC over the local network
- Sales-tax or FBR integration (if required)
- Read-only mobile view of reports for the owner

---

## 11. Open questions

Answered on 24 December 2026 (see D-15 and D-29 to D-36). Expense categories stay as listed in 3.8. Names are in English letters.

Still open:

1. **Opening cash, bank and wallet:** not known yet. Enter at go-live in the first-run wizard.
2. **Laptop and printer:** not bought yet. Keep the 4 GB design target; record the model and printer once bought.
3. **Cost correction on purchase void or return:** closed, no correction line (D-37).
4. **Sample data, register photos, bill and scope approval:** pending from the shopkeeper.

---

## 12. Glossary

| Term | Meaning |
|---|---|
| Khata | Traditional credit ledger: who owes the shopkeeper and whom the shopkeeper owes |
| Day book (daily ledger) | Chronological record of everything that happened on one day |
| Receivable / payable | Money customers owe the shop / money the shop owes suppliers |
| COGS | Cost of goods sold: what the pieces actually cost, for the pieces sold |
| Moving weighted average | Cost method where each purchase blends into one average cost per item |
| Stock value | Quantity on hand multiplied by average cost (stored exactly as integer paisa) |
| Paisa | One hundredth of a rupee; all money is stored in paisa |
| PKT | Pakistan Standard Time, UTC+5, no daylight saving |
| Posted / voided | A saved document / a cancelled document that stays visible with reversing effects |
| Business date | The date a document belongs to for the day book (can differ from when it was typed) |
| Opening balance / opening stock | Amounts entered once at go-live to carry over from the pen-registers |
| Walk-in customer | Built-in customer for cash sales with no profile |
| Stock movement | One row recording a change in an item's quantity and value; the audit trail |
| WAL | SQLite write-ahead logging mode; safer for sudden power loss |
| IPC | Messages between the app's screens (renderer) and its engine (main process) |

---

## 13. Prompts to give the AI

**To begin a phase**

> Read the roadmap. We are starting **Phase N: [name]**. List the files you will create or change, ask me any questions that block you, then implement the tasks in order. Write tests first for any rule in section 4. At the end, show me the acceptance checklist and which items pass.

**To review a finished phase**

> Review the code for Phase N against its "Done when" list and the decisions in section 2. List anything missing, any rule violated (especially money as integer paisa, writes inside transactions, no network calls), and any missing test.

**To debug a stock, profit or balance problem**

> Here is the scenario that gives the wrong number: [steps and expected versus actual]. First write a failing test that reproduces it. Then find the cause and fix it without breaking the invariants in section 4.9.

**To change scope**

> I want to add [feature]. Check it against the non-goals (1.6) and the decision log (section 2), tell me what it affects (schema, rules, screens, tests), estimate the effort, and propose which phase it belongs in.

---

*End of document. Update the decision log (section 2) whenever a decision changes, and keep this file in the repository under `docs/`.*
