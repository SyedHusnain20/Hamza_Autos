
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

-- Seed data
INSERT INTO customers (name, is_walk_in, created_at) VALUES ('Walk-in Customer', 1, 0);
INSERT INTO expense_categories (name) VALUES ('Rent'), ('Electricity'), ('Salary'), ('Transport'), ('Miscellaneous');
