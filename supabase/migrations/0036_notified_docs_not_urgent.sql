-- A document whose client has already been told (or whose renewal started / is done) no longer counts as needing attention.
create or replace view document_alerts_all as
select d.id, d.client_id, d.expiry_date,
  case
    when d.expiry_date < current_date then 'expired'
    when d.expiry_date - current_date <= os.critical_days then 'critical'
    else 'other' end as bucket
from documents d cross join office_settings os
where d.is_current and d.deleted_at is null and d.expiry_date is not null
  and d.followup not in ('client_notified', 'renewal_started', 'done')
  and (d.snoozed_until is null or d.snoozed_until <= current_date);
revoke all on document_alerts_all from anon, authenticated;
