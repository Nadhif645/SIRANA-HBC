create or replace function public.prevent_room_archive_with_open_workflows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  jakarta_now timestamp without time zone := statement_timestamp() at time zone 'Asia/Jakarta';
begin
  if old.is_archived is false and new.is_archived is true then
    if old.occupied_until is not null and old.occupied_until > jakarta_now then
      raise exception using errcode = 'P0001', message = 'Ruangan masih memiliki jadwal pemakaian aktif. Hapus jadwal atau tunggu sampai selesai sebelum mengarsipkan.';
    end if;

    if exists (
      select 1 from public.damage_tickets ticket
      where ticket.room_id = old.id and ticket.status not in ('selesai', 'ditolak')
    ) then
      raise exception using errcode = 'P0001', message = 'Ruangan masih memiliki laporan kerusakan yang belum selesai.';
    end if;

    if exists (
      select 1 from public.room_bookings booking
      where booking.room_id = old.id
        and (
          booking.status in ('diajukan_sarpras', 'menunggu_kepsek')
          or (booking.status = 'disetujui' and booking.booking_date + booking.end_time > jakarta_now)
        )
    ) then
      raise exception using errcode = 'P0001', message = 'Ruangan masih memiliki booking yang menunggu keputusan atau belum selesai.';
    end if;

    if exists (
      select 1 from public.room_item_loans loan
      where (loan.source_room_id = old.id or loan.destination_room_id = old.id)
        and loan.status not in ('dikembalikan', 'ditolak')
    ) then
      raise exception using errcode = 'P0001', message = 'Ruangan masih terhubung dengan peminjaman yang belum selesai atau belum dikembalikan.';
    end if;

    if exists (
      select 1
      from public.inventory_procurement_requests request
      join public.room_inventory_items item on item.id = request.item_id
      where item.room_id = old.id and request.status in ('menunggu_kepsek', 'disetujui')
    ) then
      raise exception using errcode = 'P0001', message = 'Ruangan masih memiliki usulan pengadaan yang belum selesai.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_room_archive_with_open_workflows() from public;
drop trigger if exists prevent_room_archive_with_open_workflows on public.rooms;
create trigger prevent_room_archive_with_open_workflows
before update of is_archived on public.rooms
for each row execute function public.prevent_room_archive_with_open_workflows();
