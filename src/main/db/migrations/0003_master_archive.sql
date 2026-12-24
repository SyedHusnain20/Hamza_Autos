-- Item names and companies can be archived, like warehouses
ALTER TABLE item_names ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
ALTER TABLE companies ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
