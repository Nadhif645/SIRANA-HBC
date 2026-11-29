create extension if not exists pg_cron;

create or replace function public.expire_unstarted_bookings_and_loans()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  local_now timestamp without time zone := timezone('Asia/Jakarta', now());
  local_date date := (timezone('Asia/Jakarta', now()))::date;
begin
  update public.room_bookings as booking
  set status = 'ditolak',
      rejection_stage = booking.status,
      sarpras_note = 'Pengajuan ditolak karena belum disetujui sebelum waktu mulai booking.',
      decision_note = 'Pengajuan ditolak karena belum disetujui sebelum waktu mulai booking.',
      updated_at = now()
  where booking.status in ('diajukan_sarpras', 'menunggu_kepsek')
    and booking.booking_date + booking.start_time <= local_now;

  update public.room_item_loans as loan
  set status = 'ditolak',
      decision_note = 'Pengajuan ditolak karena Sarpras belum mencatat mulai dipinjam sampai melewati tanggal rencana pengembalian.',
      updated_at = now()
  where loan.status = 'disetujui'
    and loan.expected_return_date < local_date;
end;
$$;

revoke all on function public.expire_unstarted_bookings_and_loans() from public, anon, authenticated;

do $$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'expire-unstarted-bookings-and-loans';

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'expire-unstarted-bookings-and-loans',
    '* * * * *',
    'select public.expire_unstarted_bookings_and_loans();'
  );
end;
$$;
