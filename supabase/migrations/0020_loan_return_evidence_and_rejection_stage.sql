alter table public.room_item_loans
  add column if not exists rejection_stage text,
  add column if not exists return_photo_urls text[] not null default '{}';

create or replace function public.capture_room_item_loan_rejection_stage()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'ditolak' and old.status is distinct from 'ditolak' then
    new.rejection_stage := old.status;
  elsif old.status = 'ditolak' and new.status = 'diajukan' then
    new.rejection_stage := null;
  end if;
  return new;
end;
$$;

drop trigger if exists room_item_loans_capture_rejection_stage on public.room_item_loans;
create trigger room_item_loans_capture_rejection_stage
before update of status on public.room_item_loans
for each row execute function public.capture_room_item_loan_rejection_stage();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('loan-return-photos', 'loan-return-photos', false, 3145728,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update set public = false, file_size_limit = 3145728,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Guru upload loan return evidence"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'loan-return-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.room_item_loans l
    where l.id::text = (storage.foldername(name))[2]
      and l.requested_by = auth.uid() and l.status = 'dipinjam'
  )
);

create policy "Read linked loan return evidence"
on storage.objects for select to authenticated
using (
  bucket_id = 'loan-return-photos'
  and exists (
    select 1 from public.room_item_loans l
    where l.requested_by::text = (storage.foldername(name))[1]
      and l.id::text = (storage.foldername(name))[2]
      and name = any(l.return_photo_urls)
      and (l.requested_by = auth.uid() or public.current_profile_role() in ('sarpras', 'kepsek', 'admin'))
  )
);

create policy "Owner delete unlinked loan return uploads"
on storage.objects for delete to authenticated
using (
  bucket_id = 'loan-return-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and not exists (
    select 1 from public.room_item_loans l where name = any(l.return_photo_urls)
  )
);

drop function if exists public.transition_room_item_loan(uuid, text, text);
create function public.transition_room_item_loan(
  p_loan_id uuid,
  p_next_status text,
  p_note text default null,
  p_return_photo_urls text[] default '{}'::text[]
)
returns public.room_item_loans
language plpgsql
security definer
set search_path = ''
as $$
declare
  loan public.room_item_loans;
  role_name text := public.current_profile_role();
  allowed boolean := false;
begin
  select l.* into loan from public.room_item_loans l where l.id = p_loan_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Pengajuan peminjaman tidak ditemukan.'; end if;
  allowed :=
    (role_name = 'sarpras' and loan.status = 'diajukan' and p_next_status in ('verifikasi_sarpras', 'ditolak'))
    or (role_name = 'sarpras' and loan.status = 'verifikasi_sarpras' and p_next_status in ('menunggu_kepsek', 'ditolak'))
    or (role_name = 'kepsek' and loan.status = 'menunggu_kepsek' and p_next_status in ('disetujui', 'ditolak'))
    or (role_name = 'sarpras' and loan.status = 'disetujui' and p_next_status = 'dipinjam')
    or (role_name = 'guru' and loan.requested_by = auth.uid() and loan.status = 'dipinjam' and p_next_status = 'menunggu_verifikasi_kembali')
    or (role_name = 'sarpras' and loan.status = 'menunggu_verifikasi_kembali' and p_next_status = 'dikembalikan');
  if not allowed then raise exception using errcode = '42501', message = 'Perubahan status peminjaman tidak diizinkan untuk peran atau tahap ini.'; end if;
  if p_next_status = 'ditolak' and length(btrim(coalesce(p_note, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penolakan minimal 5 karakter.';
  end if;
  if p_next_status = 'menunggu_verifikasi_kembali' then
    if coalesce(cardinality(p_return_photo_urls), 0) < 1 or exists (
      select 1 from unnest(p_return_photo_urls) path
      where split_part(path, '/', 1) <> auth.uid()::text
        or split_part(path, '/', 2) <> p_loan_id::text
        or not exists (select 1 from storage.objects o where o.bucket_id = 'loan-return-photos' and o.name = path)
    ) then raise exception using errcode = '22023', message = 'Lampirkan minimal satu foto bukti pengembalian yang valid.'; end if;
  elsif coalesce(cardinality(p_return_photo_urls), 0) > 0 then
    raise exception using errcode = '22023', message = 'Foto hanya dapat disimpan saat mengajukan verifikasi pengembalian.';
  end if;
  update public.room_item_loans l
  set status = p_next_status,
      return_photo_urls = case when p_next_status = 'menunggu_verifikasi_kembali' then p_return_photo_urls else l.return_photo_urls end,
      sarpras_note = case when role_name = 'sarpras' then nullif(btrim(coalesce(p_note, '')), '') else l.sarpras_note end,
      decision_note = case when p_next_status = 'ditolak' then btrim(p_note) else l.decision_note end,
      recommended_by = case when p_next_status = 'menunggu_kepsek' then auth.uid() else l.recommended_by end,
      decided_by = case when role_name = 'kepsek' then auth.uid() else l.decided_by end,
      updated_at = now()
  where l.id = p_loan_id returning l.* into loan;
  return loan;
end;
$$;
revoke all on function public.transition_room_item_loan(uuid, text, text, text[]) from public;
grant execute on function public.transition_room_item_loan(uuid, text, text, text[]) to authenticated;
