-- =====================================================================
-- 0024: wider activity log — notes, reminders and service prices are now tracked,
-- and the log can be read per person quickly. (Logins and admin actions are written by the app.)
-- =====================================================================
create index if not exists audit_user_at_idx on audit_log (user_id, at desc);
create index if not exists audit_action_at_idx on audit_log (action, at desc);

drop trigger if exists aud_notes on notes;
create trigger aud_notes after insert or update or delete on notes for each row execute function audit_row();

drop trigger if exists aud_reminders on reminders;
create trigger aud_reminders after insert or update or delete on reminders for each row execute function audit_row();

drop trigger if exists aud_services on service_templates;
create trigger aud_services after insert or update or delete on service_templates for each row execute function audit_row();
