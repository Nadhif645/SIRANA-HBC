create table if not exists public.room_deletion_audit (
  id bigint generated always as identity primary key,
  room_id uuid not null,
  room_name text not null,
  room_code text not null,
  reason text not null check (length(btrim(reason)) >= 5),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  actor_role text not null check (actor_role = 'admin'),
  before_data jsonb not null,
  occurred_at timestamptz not null default now()
);
create index if not exists room_deletion_audit_latest_idx
  on public.room_deletion_audit (occurred_at desc);

alter table public.room_deletion_audit enable row level security;
revoke all on public.room_deletion_audit from anon, authenticated;
grant select on public.room_deletion_audit to authenticated;
drop policy if exists room_deletion_audit_admin_read on public.room_deletion_audit;
create policy room_deletion_audit_admin_read
  on public.room_deletion_audit for select to authenticated
  using (public.current_profile_role() = 'admin');

revoke delete on public.rooms from authenticated;
drop policy if exists rooms_admin_delete on public.rooms;
drop policy if exists rooms_sarpras_delete on public.rooms;

create or replace function public.admin_delete_archived_room(
  p_room_id uuid,
  p_reason text,
  p_confirmation text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  room_snapshot jsonb;
  room_row public.rooms;
  actor_name_value text;
  audit_id bigint;
begin
  if public.current_profile_role() <> 'admin' then
    raise exception using errcode = '42501', message = 'Hanya Admin yang dapat menghapus ruangan secara permanen.';
  end if;
  if p_confirmation is distinct from 'DELETE' then
    raise exception using errcode = '22023', message = 'Ketik DELETE persis untuk mengonfirmasi penghapusan permanen.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penghapusan minimal 5 karakter.';
  end if;

  select room.* into room_row
  from public.rooms room
  where room.id = p_room_id and room.is_archived
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Ruangan tidak ditemukan atau belum diarsipkan.';
  end if;
  room_snapshot := to_jsonb(room_row);

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  insert into public.room_deletion_audit (
    room_id, room_name, room_code, reason, actor_id, actor_name, actor_role, before_data
  ) values (
    room_row.id, room_row.name, room_row.code, btrim(p_reason), auth.uid(),
    coalesce(actor_name_value, 'Pengguna'), 'admin', room_snapshot
  ) returning id into audit_id;

  delete from public.rooms where id = p_room_id;
  return audit_id;
end;
$$;
revoke all on function public.admin_delete_archived_room(uuid, text, text) from public;
grant execute on function public.admin_delete_archived_room(uuid, text, text) to authenticated;
