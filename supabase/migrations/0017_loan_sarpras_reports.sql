alter table public.room_item_loans
  add column if not exists sarpras_report text,
  add column if not exists sarpras_report_path text;

drop policy if exists sarpras_reports_read_authorized on storage.objects;
create policy sarpras_reports_read_authorized
  on storage.objects for select to authenticated
  using (
    bucket_id = 'sarpras-reports'
    and (
      exists (
        select 1 from public.damage_tickets as t
        where t.sarpras_report_path = name
          and (
            t.reported_by = auth.uid()
            or public.current_profile_role() in ('sarpras', 'kepsek', 'admin')
          )
      )
      or exists (
        select 1 from public.room_bookings as b
        where b.sarpras_report_path = name
          and (
            b.requested_by = auth.uid()
            or public.current_profile_role() in ('sarpras', 'kepsek', 'admin')
          )
      )
      or exists (
        select 1 from public.room_item_loans as l
        where l.sarpras_report_path = name
          and (
            l.requested_by = auth.uid()
            or public.current_profile_role() in ('sarpras', 'kepsek', 'admin')
          )
      )
    )
  );

create or replace function public.submit_room_item_loan_recommendation(
  p_loan_id uuid,
  p_report text,
  p_report_path text
)
returns public.room_item_loans
language plpgsql
security definer
set search_path = ''
as $$
declare
  loan public.room_item_loans;
begin
  if public.current_profile_role() is distinct from 'sarpras' then
    raise exception using errcode = '42501', message = 'Hanya Sarpras yang dapat meneruskan rekomendasi peminjaman.';
  end if;
  if nullif(btrim(coalesce(p_report_path, '')), '') is null
    or split_part(p_report_path, '/', 1) <> auth.uid()::text then
    raise exception using errcode = '23514', message = 'PDF rekomendasi peminjaman wajib dilampirkan.';
  end if;

  select * into loan
  from public.room_item_loans
  where id = p_loan_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Pengajuan peminjaman tidak ditemukan.';
  end if;
  if loan.status <> 'verifikasi_sarpras' then
    raise exception using errcode = '23514', message = 'Pengajuan tidak lagi dalam tahap verifikasi Sarpras.';
  end if;

  update public.room_item_loans
  set sarpras_report = nullif(btrim(coalesce(p_report, '')), ''),
      sarpras_report_path = p_report_path,
      status = 'menunggu_kepsek',
      recommended_by = auth.uid(),
      updated_at = now()
  where id = p_loan_id
  returning * into loan;

  return loan;
end;
$$;

revoke all on function public.submit_room_item_loan_recommendation(uuid, text, text) from public;
grant execute on function public.submit_room_item_loan_recommendation(uuid, text, text) to authenticated;
