alter table public.room_deletion_audit
  add column if not exists is_archived boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null,
  add column if not exists archive_reason text;

alter table public.room_deletion_audit_events
  drop constraint if exists room_deletion_audit_events_action_check,
  add constraint room_deletion_audit_events_action_check
    check (action in ('hidden_from_app_list', 'archived', 'restored'));
alter table public.room_deletion_audit_events
  drop constraint if exists room_deletion_audit_events_actor_role_check,
  add constraint room_deletion_audit_events_actor_role_check
    check (actor_role in ('sarpras', 'admin'));

create or replace function public.archive_room_deletion_audit_entry(
  p_audit_id bigint,
  p_archive boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_row public.room_deletion_audit;
  after_row public.room_deletion_audit;
  actor_name_value text;
  role_name text := public.current_profile_role();
  action_value text := case when p_archive then 'archived' else 'restored' end;
begin
  if role_name not in ('sarpras', 'admin') then
    raise exception using errcode = '42501', message = 'Hanya Sarpras atau Admin yang dapat mengarsipkan daftar penghapusan ruangan.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan arsip atau pemulihan minimal 5 karakter.';
  end if;

  select audit.* into before_row
  from public.room_deletion_audit audit
  where audit.id = p_audit_id and not audit.is_hidden
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Entri tidak ditemukan atau sudah dihapus dari daftar aplikasi.';
  end if;
  if before_row.is_archived = p_archive then
    raise exception using errcode = 'P0001', message = 'Status arsip entri sudah sesuai.';
  end if;

  update public.room_deletion_audit
  set is_archived = p_archive,
      archived_at = case when p_archive then now() else null end,
      archived_by = case when p_archive then auth.uid() else null end,
      archive_reason = case when p_archive then btrim(p_reason) else null end
  where id = p_audit_id
  returning * into after_row;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  insert into public.room_deletion_audit_events (
    audit_id, action, reason, actor_id, actor_name, actor_role, before_data
  ) values (
    p_audit_id, action_value, btrim(p_reason), auth.uid(),
    coalesce(actor_name_value, 'Pengguna'), role_name, to_jsonb(before_row)
  );
  return to_jsonb(after_row);
end;
$$;
revoke all on function public.archive_room_deletion_audit_entry(bigint, boolean, text) from public;
grant execute on function public.archive_room_deletion_audit_entry(bigint, boolean, text) to authenticated;
