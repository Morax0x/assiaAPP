-- 0032: restoring from the trash brings back everything that was deleted together
--  * restoring a client also restores its employees and its documents that were deleted at the same time
--  * restoring a document whose client is in the trash restores that client too (instead of refusing)
create or replace function restore_record(p_table text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t timestamptz; cid uuid;
begin
  if p_table = 'clients' then
    if not has_perm('clients.delete') then raise exception 'forbidden'; end if;
    select deleted_at into t from clients where id = p_id;
    update clients set deleted_at = null where id = p_id;
    if t is not null then
      update clients set deleted_at = null where parent_id = p_id and deleted_at between t - interval '10 minutes' and t + interval '10 minutes';
      update documents set deleted_at = null
        where deleted_at between t - interval '10 minutes' and t + interval '10 minutes'
          and client_id in (select id from clients where id = p_id or parent_id = p_id) ;
    end if;
  elsif p_table = 'transactions' then
    if not has_perm('txn.delete') then raise exception 'forbidden'; end if;
    if exists (select 1 from transactions t2 join clients c on c.id = t2.client_id where t2.id = p_id and c.deleted_at is not null) then
      raise exception 'استرجع العميل أولاً';
    end if;
    update transactions set deleted_at = null where id = p_id;
  elsif p_table = 'documents' then
    if not has_perm('docs.delete') then raise exception 'forbidden'; end if;
    select d.client_id into cid from documents d where d.id = p_id;
    if cid is not null and exists (select 1 from clients where id = cid and deleted_at is not null) then
      if not has_perm('clients.delete') then raise exception 'استرجع العميل أولاً'; end if;
      update clients set deleted_at = null where id = cid;
    end if;
    update documents set deleted_at = null where id = p_id;
  else raise exception 'unsupported table';
  end if;
  insert into audit_log(user_id, action, entity, entity_id) values (auth.uid(), 'restore', p_table, p_id::text);
end $$;
grant execute on function restore_record(text, uuid) to authenticated;
revoke execute on function restore_record(text, uuid) from anon;

-- Safety net: the trash is the only way a document leaves the library. Nothing is ever erased from the database.
