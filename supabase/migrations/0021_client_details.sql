-- More client details that can be edited from the client page.
alter table clients
  add column if not exists id_number text,
  add column if not exists nationality text,
  add column if not exists license_no text,
  add column if not exists contact_person text,
  add column if not exists address text;
