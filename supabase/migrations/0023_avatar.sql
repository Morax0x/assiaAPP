-- Small profile picture (stored as a compressed data URL, a few KB).
alter table profiles add column if not exists avatar text;
