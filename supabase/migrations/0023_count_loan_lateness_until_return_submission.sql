alter table public.room_item_loans
  add column if not exists return_submitted_at timestamptz;

update public.room_item_loans
set return_submitted_at = updated_at
where status = 'menunggu_verifikasi_kembali'
  and return_submitted_at is null;

create or replace function public.capture_room_item_loan_return_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status is distinct from new.status
    and new.status = 'menunggu_verifikasi_kembali' then
    new.return_submitted_at := now();
  elsif old.status = 'ditolak' and new.status = 'diajukan' then
    new.return_submitted_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists room_item_loans_capture_return_submission on public.room_item_loans;
create trigger room_item_loans_capture_return_submission
before update of status on public.room_item_loans
for each row execute function public.capture_room_item_loan_return_submission();
