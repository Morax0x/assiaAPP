-- =====================================================================
-- 0025: passkeys — sign in with Face ID / fingerprint on a phone or laptop.
-- The biometric never leaves the device; we only keep the public key.
-- =====================================================================
create table if not exists passkeys (
  id           text primary key,                 -- credential id (base64url)
  user_id      uuid not null references profiles(id) on delete cascade,
  public_key   text not null,                    -- base64url
  counter      bigint not null default 0,
  transports   text,                             -- JSON array
  device_name  text,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists passkeys_user_idx on passkeys (user_id);
alter table passkeys enable row level security;
create policy passkeys_own_read on passkeys for select using (user_id = auth.uid() or has_perm('users.manage'));
-- no write policies: all writes go through the server (service role)
