-- Local-only verification fixture for Milestone 1 (S0 baseline / S1 verification).
-- DO NOT apply this file to the remote database.
-- Usage (from ekono-backend/):
--   pnpm exec wrangler d1 execute ekono_db --local --file=fixtures/market-fuel-baseline.sql
--
-- Shape:
--   market:    latest 2026-11-15 (3 commodities: 2 with items, 1 empty) + older 2026-10-15 (1 commodity)
--   cigarette: latest 2026-11-15 (1 commodity)
--   fuel:      Diesel latest 2026-11-15 (3 sections: 2 with items, 1 empty) + older (1 section)
--              Gasoline latest 2026-11-15 (1 section)

DELETE FROM PriceItem;
DELETE FROM PriceCommodity;
DELETE FROM PriceGroup;
DELETE FROM FuelItem;
DELETE FROM FuelSection;
DELETE FROM FuelType;

INSERT INTO PriceGroup (id, date, category, report_date) VALUES
  ('pg-market-latest', 'November 15, 2026', 'market', '2026-11-15'),
  ('pg-market-older', 'October 15, 2026', 'market', '2026-10-15'),
  ('pg-cig-latest', 'November 15, 2026', 'cigarette', '2026-11-15');

INSERT INTO PriceCommodity (id, group_id, commodity) VALUES
  ('pc-rice', 'pg-market-latest', 'Rice'),
  ('pc-fish', 'pg-market-latest', 'Fish'),
  ('pc-empty', 'pg-market-latest', 'No Items Commodity'),
  ('pc-old-rice', 'pg-market-older', 'Rice');

INSERT INTO PriceItem (id, commodity_id, specification, price) VALUES
  ('pi-rice-regular', 'pc-rice', 'Regular Milled', 48.5),
  ('pi-rice-well', 'pc-rice', 'Well Milled', 54),
  ('pi-fish-tilapia', 'pc-fish', 'Tilapia', 120),
  ('pi-fish-bangus', 'pc-fish', 'Bangus', 180),
  ('pi-fish-galunggong', 'pc-fish', 'Galunggong', 160),
  ('pi-old-rice', 'pc-old-rice', 'Regular Milled', 46);

INSERT INTO FuelType (id, name, description, date, report_date) VALUES
  ('ft-diesel-latest', 'Diesel', 'Diesel prices in Philippines', 'Diesel prices in the Philippines - 15-Nov-2026', '2026-11-15'),
  ('ft-diesel-older', 'Diesel', 'Diesel prices in Philippines', 'Diesel prices in the Philippines - 15-Oct-2026', '2026-10-15'),
  ('ft-gasoline-latest', 'Gasoline', 'Gasoline prices in Philippines', 'Gasoline prices in the Philippines - 15-Nov-2026', '2026-11-15');

INSERT INTO FuelSection (id, fuel_id, name) VALUES
  ('fs-diesel-analytics', 'ft-diesel-latest', 'analytics'),
  ('fs-diesel-general', 'ft-diesel-latest', 'generalInfo'),
  ('fs-diesel-empty', 'ft-diesel-latest', 'emptySection'),
  ('fs-diesel-old-analytics', 'ft-diesel-older', 'analytics'),
  ('fs-gasoline-general', 'ft-gasoline-latest', 'generalInfo');

INSERT INTO FuelItem (id, section_id, specification, value) VALUES
  ('fi-da-1', 'fs-diesel-analytics', 'Price versus USD', '0.95'),
  ('fi-da-2', 'fs-diesel-analytics', 'Price versus EUR', '0.80'),
  ('fi-dg-1', 'fs-diesel-general', 'Date', '15-Nov-2026'),
  ('fi-dold-1', 'fs-diesel-old-analytics', 'Price versus USD', '0.90'),
  ('fi-gg-1', 'fs-gasoline-general', 'Date', '15-Nov-2026');
