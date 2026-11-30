-- Remember how long each person's code is, so the sign-in page can open by itself when the last digit is typed
-- (older codes may be 4, 5 or 6 digits; the app learns the length at the next successful sign-in).
alter table user_pins add column if not exists pin_len smallint;
