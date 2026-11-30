alter table public.room_deletion_audit
  add column if not exists is_hidden boolean not null default false,
  add column if not exists hidden_at timestamptz,
  add column if not exists hidden_by uuid references public.profiles(id) on delete set null,
  add column if not exists hide_reason text;

create table if not exists public.room_deletion_audit_events (
  id bigint generated always as identity primary key,
  audit_id bigint not null,
  action text not null check (action = 'hidden_from_app_list'),
  reason text not null check (length(btrim(reason)) >= 5),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  actor_role text not null check (actor_role = 'admin'),
  before_data jsonb not null,
  occurred_at timestamptz not null default now()
);
create index if not exists room_deletion_audit_events_latest_idx
  on public.room_deletion_audit_events (audit_id, occurred_at desc);

alter table public.room_deletion_audit_events enable row level security;
revoke all on public.room_deletion_audit_events from anon, authenticated;
grant select on public.room_deletion_audit_events to authenticated;
drop policy if exists room_deletion_audit_events_admin_read on public.room_deletion_audit_events;
create policy room_deletion_audit_events_admin_read
  on public.room_deletion_audit_events for select to authenticated
  using (public.current_profile_role() = 'admin');

drop policy if exists room_deletion_audit_admin_read on public.room_deletion_audit;
create policy room_deletion_audit_admin_read
  on public.room_deletion_audit for select to authenticated
  using (public.current_profile_role() in ('sarpras', 'admin'));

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
  where audit.id = p_audit_id and not audit.is_hidden
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Entri tidak ditemukan atau sudah dihapus dari daftar.';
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
