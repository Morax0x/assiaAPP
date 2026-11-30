-- Shared office notes: anyone signed in can write, pin, edit and delete notes.
create table notes (
  id         uuid primary key default gen_random_uuid(),
  title      text,
  body       text not null default '',
  color      text not null default 'plain',
  pinned     boolean not null default false,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (length(trim(coalesce(title, ''))) > 0 or length(trim(body)) > 0)
);
create index notes_order_idx on notes (pinned desc, updated_at desc);
alter table notes enable row level security;
create policy notes_read   on notes for select to authenticated using (true);
create policy notes_insert on notes for insert to authenticated with check (true);
create policy notes_update on notes for update to authenticated using (true);
create policy notes_delete on notes for delete to authenticated using (true);
