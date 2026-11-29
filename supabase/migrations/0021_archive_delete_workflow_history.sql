alter table public.room_bookings
  add column if not exists is_archived boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null,
  add column if not exists archive_reason text;

alter table public.room_item_loans
  add column if not exists is_archived boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null,
  add column if not exists archive_reason text;

alter table public.inventory_procurement_requests
  add column if not exists is_archived boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null,
  add column if not exists archive_reason text;

-- Booking deletion must go through the audited RPC, never direct table DELETE.
revoke delete on public.room_bookings from authenticated;
drop policy if exists room_bookings_admin_delete on public.room_bookings;

create table if not exists public.admin_history_audit (
  id bigint generated always as identity primary key,
  entity_kind text not null check (entity_kind in ('booking', 'loan', 'procurement', 'revision_archive')),
  record_id text not null,
  action text not null check (action in ('archived', 'restored', 'deleted')),
  reason text not null check (length(btrim(reason)) >= 5),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text,
  before_data jsonb not null,
  after_data jsonb,
  occurred_at timestamptz not null default now()
);
create index if not exists admin_history_audit_latest_idx
  on public.admin_history_audit (entity_kind, occurred_at desc);

alter table public.admin_history_audit enable row level security;
revoke all on public.admin_history_audit from anon, authenticated;
grant select on public.admin_history_audit to authenticated;
drop policy if exists admin_history_audit_read_admin on public.admin_history_audit;
create policy admin_history_audit_read_admin
  on public.admin_history_audit for select to authenticated
  using (public.current_profile_role() = 'admin');

create or replace function public.archive_workflow_history(
  p_entity_kind text,
  p_record_id uuid,
  p_archive boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_row jsonb;
  after_row jsonb;
  action_value text := case when p_archive then 'archived' else 'restored' end;
begin
  if public.current_profile_role() not in ('sarpras', 'admin') then
    raise exception using errcode = '42501', message = 'Hanya Wakasek Sarpras atau Admin yang dapat mengarsipkan riwayat.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan arsip minimal 5 karakter.';
  end if;

  if p_entity_kind = 'booking' then
    select to_jsonb(b) into before_row from public.room_bookings b where b.id = p_record_id for update;
    if before_row is null or before_row->>'status' not in ('disetujui', 'ditolak', 'dibatalkan') then
      raise exception using errcode = 'P0001', message = 'Booking hanya dapat diarsipkan setelah diputuskan atau dibatalkan.';
    end if;
    if (before_row->>'is_archived')::boolean = p_archive then raise exception using errcode = 'P0001', message = 'Status arsip booking sudah sesuai.'; end if;
    update public.room_bookings b set is_archived = p_archive,
      archived_at = case when p_archive then now() else null end,
      archived_by = case when p_archive then auth.uid() else null end,
      archive_reason = case when p_archive then btrim(p_reason) else null end
    where b.id = p_record_id returning to_jsonb(b) into after_row;
  elsif p_entity_kind = 'loan' then
    select to_jsonb(l) into before_row from public.room_item_loans l where l.id = p_record_id for update;
    if before_row is null or before_row->>'status' not in ('dikembalikan', 'ditolak') then
      raise exception using errcode = 'P0001', message = 'Peminjaman hanya dapat diarsipkan setelah dikembalikan atau ditolak.';
    end if;
    if (before_row->>'is_archived')::boolean = p_archive then raise exception using errcode = 'P0001', message = 'Status arsip peminjaman sudah sesuai.'; end if;
    update public.room_item_loans l set is_archived = p_archive,
      archived_at = case when p_archive then now() else null end,
      archived_by = case when p_archive then auth.uid() else null end,
      archive_reason = case when p_archive then btrim(p_reason) else null end
    where l.id = p_record_id returning to_jsonb(l) into after_row;
  elsif p_entity_kind = 'procurement' then
    select to_jsonb(r) into before_row from public.inventory_procurement_requests r where r.id = p_record_id for update;
    if before_row is null or before_row->>'status' not in ('selesai', 'ditolak') then
      raise exception using errcode = 'P0001', message = 'Rekomendasi hanya dapat diarsipkan setelah barang diterima atau usulan ditolak.';
    end if;
    if (before_row->>'is_archived')::boolean = p_archive then raise exception using errcode = 'P0001', message = 'Status arsip rekomendasi sudah sesuai.'; end if;
    update public.inventory_procurement_requests r set is_archived = p_archive,
      archived_at = case when p_archive then now() else null end,
      archived_by = case when p_archive then auth.uid() else null end,
      archive_reason = case when p_archive then btrim(p_reason) else null end
    where r.id = p_record_id returning to_jsonb(r) into after_row;
  else
    raise exception using errcode = '22023', message = 'Jenis riwayat tidak didukung untuk pengarsipan.';
  end if;

  insert into public.admin_history_audit(entity_kind, record_id, action, reason, actor_id, actor_role, before_data, after_data)
  values (p_entity_kind, p_record_id::text, action_value, btrim(p_reason), auth.uid(), public.current_profile_role(), before_row, after_row);
  return after_row;
end;
$$;
revoke all on function public.archive_workflow_history(text, uuid, boolean, text) from public;
grant execute on function public.archive_workflow_history(text, uuid, boolean, text) to authenticated;

create or replace function public.admin_delete_archived_history(
  p_entity_kind text,
  p_record_ids text[],
  p_reason text,
  p_confirmation text
)
returns table(entity_kind text, record_id text, cleanup_files jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  record_value text;
  before_row jsonb;
  files_value jsonb;
  requested_count integer;
begin
  if public.current_profile_role() <> 'admin' then
    raise exception using errcode = '42501', message = 'Hanya Admin yang dapat menghapus riwayat secara permanen.';
  end if;
  if p_confirmation is distinct from 'DELETE' then
    raise exception using errcode = '22023', message = 'Ketik DELETE persis untuk mengonfirmasi penghapusan permanen.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penghapusan minimal 5 karakter.';
  end if;
  if coalesce(cardinality(p_record_ids), 0) = 0 or cardinality(p_record_ids) > 100 then
    raise exception using errcode = '22023', message = 'Pilih antara 1 sampai 100 riwayat untuk dihapus.';
  end if;
  requested_count := cardinality(array(select distinct unnest(p_record_ids)));

  foreach record_value in array p_record_ids loop
    before_row := null;
    files_value := '[]'::jsonb;
    if p_entity_kind = 'booking' then
      select to_jsonb(b) into before_row from public.room_bookings b
      where b.id = record_value::uuid and b.is_archived and b.status in ('disetujui', 'ditolak', 'dibatalkan') for update;
      if before_row is not null then
        files_value := jsonb_strip_nulls(jsonb_build_array(
          case when nullif(before_row->>'letter_path', '') is not null then jsonb_build_object('bucket', 'booking-letters', 'path', before_row->>'letter_path') end,
          case when nullif(before_row->>'sarpras_report_path', '') is not null then jsonb_build_object('bucket', 'sarpras-reports', 'path', before_row->>'sarpras_report_path') end
        ));
        delete from public.room_bookings b where b.id = record_value::uuid;
      end if;
    elsif p_entity_kind = 'loan' then
      select to_jsonb(l) into before_row from public.room_item_loans l
      where l.id = record_value::uuid and l.is_archived and l.status in ('dikembalikan', 'ditolak') for update;
      if before_row is not null then
        select coalesce(jsonb_agg(file_entry), '[]'::jsonb) into files_value from (
          select jsonb_build_object('bucket', 'sarpras-reports', 'path', before_row->>'sarpras_report_path') as file_entry
          where nullif(before_row->>'sarpras_report_path', '') is not null
          union all
          select jsonb_build_object('bucket', 'loan-return-photos', 'path', photo_path) as file_entry
          from jsonb_array_elements_text(coalesce(before_row->'return_photo_urls', '[]'::jsonb)) as photos(photo_path)
        ) files;
        delete from public.room_item_loans l where l.id = record_value::uuid;
      end if;
    elsif p_entity_kind = 'procurement' then
      select to_jsonb(r) into before_row from public.inventory_procurement_requests r
      where r.id = record_value::uuid and r.is_archived and r.status in ('selesai', 'ditolak') for update;
      if before_row is not null then delete from public.inventory_procurement_requests r where r.id = record_value::uuid; end if;
    elsif p_entity_kind = 'revision_archive' then
      select to_jsonb(a) into before_row from public.submission_revision_archives a
      where a.id = record_value::bigint for update;
      if before_row is not null then delete from public.submission_revision_archives a where a.id = record_value::bigint; end if;
    else
      raise exception using errcode = '22023', message = 'Jenis riwayat tidak didukung untuk penghapusan.';
    end if;
    if before_row is null then
      raise exception using errcode = 'P0001', message = 'Semua riwayat harus sudah diarsipkan sebelum dihapus permanen.';
    end if;
    insert into public.admin_history_audit(entity_kind, record_id, action, reason, actor_id, actor_role, before_data)
    values (p_entity_kind, record_value, 'deleted', btrim(p_reason), auth.uid(), public.current_profile_role(), before_row);
    entity_kind := p_entity_kind;
    record_id := record_value;
    cleanup_files := files_value;
    return next;
  end loop;
  if requested_count <> cardinality(p_record_ids) then
    raise exception using errcode = '22023', message = 'ID riwayat duplikat tidak diizinkan.';
  end if;
end;
$$;
revoke all on function public.admin_delete_archived_history(text, text[], text, text) from public;
grant execute on function public.admin_delete_archived_history(text, text[], text, text) to authenticated;

-- Admin performs Storage cleanup only after the database records and audit snapshots are committed.
grant delete on storage.objects to authenticated;
drop policy if exists loan_return_photos_admin_delete on storage.objects;
create policy loan_return_photos_admin_delete on storage.objects for delete to authenticated
using (bucket_id = 'loan-return-photos' and public.current_profile_role() = 'admin');
