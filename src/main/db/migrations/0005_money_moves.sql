-- Money that moves without touching profit: between cash, bank and wallet, or to and from the owner
CREATE TABLE money_moves (
  id INTEGER PRIMARY KEY, doc_no TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('transfer','owner_took','owner_added')),
  from_method TEXT CHECK (from_method IN ('cash','bank','wallet')),
  to_method TEXT CHECK (to_method IN ('cash','bank','wallet')),
  amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
  business_date TEXT NOT NULL, note TEXT,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  voided_at INTEGER, void_reason TEXT, created_at INTEGER NOT NULL,
  CHECK ((kind = 'transfer' AND from_method IS NOT NULL AND to_method IS NOT NULL AND from_method <> to_method)
    OR (kind = 'owner_took' AND from_method IS NOT NULL AND to_method IS NULL)
    OR (kind = 'owner_added' AND from_method IS NULL AND to_method IS NOT NULL)));
CREATE INDEX idx_moves_date ON money_moves(business_date);
