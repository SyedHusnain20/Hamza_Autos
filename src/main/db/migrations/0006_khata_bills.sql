-- Khata bills: a numbered grouping of unbilled entries, returns and payments.
-- The figures are stored as they were on the day, so a reprint never changes.
CREATE TABLE customer_bills (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  business_date TEXT NOT NULL,
  previous_paisa INTEGER NOT NULL, subtotal_paisa INTEGER NOT NULL, total_paisa INTEGER NOT NULL,
  returns_paisa INTEGER NOT NULL, paid_paisa INTEGER NOT NULL, advance_back_paisa INTEGER NOT NULL,
  remaining_paisa INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','restored')),
  created_at INTEGER NOT NULL, restored_at INTEGER,
  CHECK (total_paisa = previous_paisa + subtotal_paisa),
  CHECK (remaining_paisa = total_paisa - returns_paisa - paid_paisa + advance_back_paisa));
CREATE TABLE supplier_bills (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  business_date TEXT NOT NULL,
  previous_paisa INTEGER NOT NULL, subtotal_paisa INTEGER NOT NULL, total_paisa INTEGER NOT NULL,
  returns_paisa INTEGER NOT NULL, paid_paisa INTEGER NOT NULL, advance_back_paisa INTEGER NOT NULL,
  remaining_paisa INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','restored')),
  created_at INTEGER NOT NULL, restored_at INTEGER,
  CHECK (total_paisa = previous_paisa + subtotal_paisa),
  CHECK (remaining_paisa = total_paisa - returns_paisa - paid_paisa + advance_back_paisa));

-- Unbilled means on_khata = 1, posted, and no bill. Everything already saved stays off the khata lists.
ALTER TABLE sales ADD COLUMN on_khata INTEGER NOT NULL DEFAULT 0 CHECK (on_khata IN (0,1));
ALTER TABLE sales ADD COLUMN customer_bill_id INTEGER REFERENCES customer_bills(id);
ALTER TABLE sale_returns ADD COLUMN on_khata INTEGER NOT NULL DEFAULT 0 CHECK (on_khata IN (0,1));
ALTER TABLE sale_returns ADD COLUMN customer_bill_id INTEGER REFERENCES customer_bills(id);
ALTER TABLE purchases ADD COLUMN on_khata INTEGER NOT NULL DEFAULT 0 CHECK (on_khata IN (0,1));
ALTER TABLE purchases ADD COLUMN supplier_bill_id INTEGER REFERENCES supplier_bills(id);
-- An edited purchase keeps its place in the queue of stock ("oldest sells first")
ALTER TABLE purchases ADD COLUMN lot_position INTEGER;
-- and remembers the stock value it stands for, when its sold pieces went in at an older price
ALTER TABLE purchases ADD COLUMN stock_paisa INTEGER;
ALTER TABLE purchase_returns ADD COLUMN on_khata INTEGER NOT NULL DEFAULT 0 CHECK (on_khata IN (0,1));
ALTER TABLE purchase_returns ADD COLUMN supplier_bill_id INTEGER REFERENCES supplier_bills(id);
ALTER TABLE payments ADD COLUMN on_khata INTEGER NOT NULL DEFAULT 0 CHECK (on_khata IN (0,1));
ALTER TABLE payments ADD COLUMN customer_bill_id INTEGER REFERENCES customer_bills(id);
ALTER TABLE payments ADD COLUMN supplier_bill_id INTEGER REFERENCES supplier_bills(id);

CREATE INDEX idx_sales_bill ON sales(customer_bill_id);
CREATE INDEX idx_sale_returns_bill ON sale_returns(customer_bill_id);
CREATE INDEX idx_purchases_bill ON purchases(supplier_bill_id);
CREATE INDEX idx_purchase_returns_bill ON purchase_returns(supplier_bill_id);
CREATE INDEX idx_payments_cbill ON payments(customer_bill_id);
CREATE INDEX idx_payments_sbill ON payments(supplier_bill_id);

-- Archiving of customers and suppliers is being removed, so nobody may stay hidden
UPDATE customers SET archived = 0;
UPDATE suppliers SET archived = 0;
