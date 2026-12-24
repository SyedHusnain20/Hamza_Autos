-- What the bill showed on the day it was made, so a reprint never changes
ALTER TABLE sales ADD COLUMN prev_balance_paisa INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sales ADD COLUMN paid_paisa INTEGER NOT NULL DEFAULT 0;

-- New reason: a mistake in the opening entry corrects stock and is not a stock loss
CREATE TABLE stock_adjustments_new (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE, item_id INTEGER NOT NULL REFERENCES items(id),
  qty_delta INTEGER NOT NULL CHECK (qty_delta <> 0), value_delta_paisa INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('count_correction','damaged','lost','other','opening_mistake')),
  note TEXT, business_date TEXT NOT NULL, created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  voided_at INTEGER, void_reason TEXT);
INSERT INTO stock_adjustments_new (id, doc_no, item_id, qty_delta, value_delta_paisa, reason, note, business_date, created_at, status, voided_at, void_reason)
  SELECT id, doc_no, item_id, qty_delta, value_delta_paisa, reason, note, business_date, created_at, status, voided_at, void_reason FROM stock_adjustments;
DROP TABLE stock_adjustments;
ALTER TABLE stock_adjustments_new RENAME TO stock_adjustments;
