-- Keep room-linked workflow rows queryable after a room and its inventory are deleted.
-- UUIDs remain on historical rows; new/changed references must still be valid.

alter table public.room_bookings
  drop constraint if exists room_bookings_room_id_fkey;

alter table public.room_item_loans
  drop constraint if exists room_item_loans_item_id_fkey,
  drop constraint if exists room_item_loans_source_room_id_fkey,
  drop constraint if exists room_item_loans_destination_room_id_fkey;

alter table public.inventory_procurement_requests
  drop constraint if exists inventory_procurement_requests_item_id_fkey;

create or replace function public.validate_room_workflow_references()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'room_bookings' then
    if not exists (select 1 from public.rooms room where room.id = new.room_id) then
      raise exception using errcode = '23503', message = 'Ruangan booking tidak ditemukan.';
    end if;
  elsif tg_table_name = 'room_item_loans' then
    if not exists (select 1 from public.room_inventory_items item where item.id = new.item_id)
       or not exists (select 1 from public.rooms room where room.id = new.source_room_id)
       or not exists (select 1 from public.rooms room where room.id = new.destination_room_id) then
      raise exception using errcode = '23503', message = 'Barang atau ruangan peminjaman tidak ditemukan.';
    end if;
  elsif tg_table_name = 'inventory_procurement_requests' then
    if not exists (select 1 from public.room_inventory_items item where item.id = new.item_id) then
      raise exception using errcode = '23503', message = 'Barang pengadaan tidak ditemukan.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.validate_room_workflow_references() from public;

drop trigger if exists room_bookings_validate_references on public.room_bookings;
create trigger room_bookings_validate_references
before insert or update of room_id on public.room_bookings
for each row execute function public.validate_room_workflow_references();

drop trigger if exists room_item_loans_validate_references on public.room_item_loans;
create trigger room_item_loans_validate_references
before insert or update of item_id, source_room_id, destination_room_id on public.room_item_loans
for each row execute function public.validate_room_workflow_references();

drop trigger if exists inventory_procurement_validate_references on public.inventory_procurement_requests;
create trigger inventory_procurement_validate_references
before insert or update of item_id on public.inventory_procurement_requests
for each row execute function public.validate_room_workflow_references();

create or replace function public.prevent_unsafe_room_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  jakarta_now timestamp without time zone := statement_timestamp() at time zone 'Asia/Jakarta';
begin
  if exists (
    select 1 from public.damage_tickets ticket
    where ticket.room_id = old.id and ticket.status not in ('selesai', 'ditolak')
  ) then
    raise exception using errcode = 'P0001', message = 'Ruangan tidak dapat dihapus karena masih ada laporan kerusakan yang belum selesai.';
  end if;

  if exists (
    select 1 from public.room_bookings booking
    where booking.room_id = old.id
      and (booking.status in ('diajukan_sarpras', 'menunggu_kepsek')
        or (booking.status = 'disetujui' and booking.booking_date + booking.end_time > jakarta_now))
  ) then
    raise exception using errcode = 'P0001', message = 'Ruangan tidak dapat dihapus karena masih memiliki booking aktif atau yang akan berlangsung.';
  end if;

  if exists (
    select 1 from public.room_item_loans loan
    where (loan.source_room_id = old.id or loan.destination_room_id = old.id)
      and loan.status not in ('dikembalikan', 'ditolak')
  ) then
    raise exception using errcode = 'P0001', message = 'Ruangan tidak dapat dihapus karena masih memiliki peminjaman yang belum selesai.';
  end if;

  if exists (
    select 1
    from public.room_inventory_items item
    join public.inventory_procurement_requests request on request.item_id = item.id
    where item.room_id = old.id and request.status in ('menunggu_kepsek', 'disetujui')
  ) then
    raise exception using errcode = 'P0001', message = 'Ruangan tidak dapat dihapus karena masih memiliki usulan pengadaan yang belum selesai.';
  end if;

  return old;
end;
$$;
