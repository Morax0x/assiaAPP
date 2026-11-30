-- Notes: public (everyone) or private (only me, or me and the person it is addressed to), plus an optional reminder date.
alter table notes
  add column if not exists visibility text not null default 'public' check (visibility in ('public', 'private')),
  add column if not exists assigned_to uuid references profiles(id),
  add column if not exists remind_date date,
  add column if not exists done boolean not null default false,
  add column if not exists done_at timestamptz;
create index if not exists notes_remind_idx on notes (remind_date) where remind_date is not null and not done;

drop policy if exists notes_read on notes;
create policy notes_read on notes for select to authenticated
  using (visibility = 'public' or created_by = auth.uid() or assigned_to = auth.uid());
