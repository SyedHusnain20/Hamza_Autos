-- Adjustments can be voided
ALTER TABLE stock_adjustments ADD COLUMN status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided'));
ALTER TABLE stock_adjustments ADD COLUMN voided_at INTEGER;
ALTER TABLE stock_adjustments ADD COLUMN void_reason TEXT;

-- Links a cash refund to its return, so voiding the return reverses it
ALTER TABLE payments ADD COLUMN sale_return_id INTEGER REFERENCES sale_returns(id);

-- New movement types for voiding returns and adjustments
CREATE TABLE stock_movements_new (
  id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES items(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN
    ('opening','purchase','purchase_void','purchase_return','purchase_return_void',
     'sale','sale_void','sale_return','sale_return_void','adjustment','adjustment_void')),
  qty_delta INTEGER NOT NULL, value_delta_paisa INTEGER NOT NULL,
  ref_table TEXT, ref_id INTEGER, created_at INTEGER NOT NULL);
INSERT INTO stock_movements_new SELECT * FROM stock_movements;
DROP TABLE stock_movements;
ALTER TABLE stock_movements_new RENAME TO stock_movements;
CREATE INDEX idx_mov_item ON stock_movements(item_id);
