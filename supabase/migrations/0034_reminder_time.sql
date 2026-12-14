-- Reminders can carry an optional time of day (Asia/Dubai). Without a time the reminder is a day reminder,
-- pushed at 09:00 that day. notified_at stops the same reminder from being pushed twice.
alter table reminders
  add column if not exists remind_time time,
  add column if not exists notified_at timestamptz;

-- reminders that were already in the past when this shipped must not all fire at once
update reminders set notified_at = now() where notified_at is null and remind_date < current_date;
