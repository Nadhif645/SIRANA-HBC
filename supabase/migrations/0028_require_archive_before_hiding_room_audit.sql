create or replace function public.admin_hide_room_deletion_audit_entry(
  p_audit_id bigint,
  p_reason text,
  p_confirmation text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_row public.room_deletion_audit;
  actor_name_value text;
begin
  if public.current_profile_role() <> 'admin' then
    raise exception using errcode = '42501', message = 'Hanya Admin yang dapat menghapus entri dari daftar aplikasi.';
  end if;
  if p_confirmation is distinct from 'DELETE' then
    raise exception using errcode = '22023', message = 'Ketik DELETE persis untuk mengonfirmasi.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penghapusan dari daftar minimal 5 karakter.';
  end if;

  select audit.* into before_row
  from public.room_deletion_audit audit
  where audit.id = p_audit_id and not audit.is_hidden and audit.is_archived
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'Entri harus diarsipkan terlebih dahulu sebelum dihapus dari daftar.';
  end if;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();

  update public.room_deletion_audit
  set is_hidden = true, hidden_at = now(), hidden_by = auth.uid(), hide_reason = btrim(p_reason)
  where id = p_audit_id;

  insert into public.room_deletion_audit_events (
    audit_id, action, reason, actor_id, actor_name, actor_role, before_data
  ) values (
    p_audit_id, 'hidden_from_app_list', btrim(p_reason), auth.uid(),
    coalesce(actor_name_value, 'Pengguna'), 'admin', to_jsonb(before_row)
  );
  return p_audit_id;
end;
$$;
revoke all on function public.admin_hide_room_deletion_audit_entry(bigint, text, text) from public;
grant execute on function public.admin_hide_room_deletion_audit_entry(bigint, text, text) to authenticated;
