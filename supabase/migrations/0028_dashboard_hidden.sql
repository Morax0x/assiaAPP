-- The owner can tidy the "latest treasury movements" list on the home page.
-- This only hides a row from that list: balances, reports and the treasury page are untouched.
alter table ledger_entries add column if not exists dashboard_hidden boolean not null default false;
