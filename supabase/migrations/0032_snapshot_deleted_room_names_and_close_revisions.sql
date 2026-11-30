alter table public.damage_tickets
  add column if not exists room_name_snapshot text;
alter table public.room_bookings
  add column if not exists room_name_snapshot text;

update public.damage_tickets ticket
set room_name_snapshot = room.name
from public.rooms room
where ticket.room_id = room.id and ticket.room_name_snapshot is null;

update public.room_bookings booking
set room_name_snapshot = room.name
from public.rooms room
where booking.room_id = room.id and booking.room_name_snapshot is null;

update public.room_bookings booking
set room_name_snapshot = audit.room_name
from public.room_deletion_audit audit
where booking.room_id = audit.room_id
  and booking.room_name_snapshot is null;

update public.damage_tickets ticket
set room_name_snapshot = deleted_room.room_name
from (
  select t.id as ticket_id, min(a.room_name) as room_name
  from public.damage_tickets t
  join public.room_deletion_audit a
    on a.before_data ->> 'location' = t.location
  where t.room_id is null and t.room_name_snapshot is null
  group by t.id
  having count(distinct a.room_name) = 1
) deleted_room
where ticket.id = deleted_room.ticket_id;

create or replace function public.snapshot_deleted_room_names()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.room_bookings
  set room_name_snapshot = old.name
  where room_id = old.id and room_name_snapshot is null;

  update public.damage_tickets
  set room_name_snapshot = old.name
  where room_id = old.id and room_name_snapshot is null;

  return old;
end;
$$;

revoke all on function public.snapshot_deleted_room_names() from public;
drop trigger if exists snapshot_deleted_room_names on public.rooms;
create trigger snapshot_deleted_room_names
before delete on public.rooms
for each row execute function public.snapshot_deleted_room_names();

create or replace function public.prevent_revision_after_room_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'room_bookings'
    and old.status = 'ditolak' and new.status = 'diajukan_sarpras'
    and not exists (select 1 from public.rooms room where room.id = old.room_id) then
    raise exception using errcode = 'P0001', message = 'Booking tidak dapat direvisi karena ruangannya sudah dihapus. Buat booking baru di ruangan yang tersedia.';
  elsif tg_table_name = 'damage_tickets'
    and old.status = 'ditolak' and new.status = 'diajukan'
    and old.room_id is null then
    raise exception using errcode = 'P0001', message = 'Laporan tidak dapat direvisi karena ruangannya sudah dihapus.';
  elsif tg_table_name = 'room_item_loans'
    and old.status = 'ditolak' and new.status = 'diajukan'
    and (
      not exists (select 1 from public.room_inventory_items item where item.id = old.item_id)
      or not exists (select 1 from public.rooms room where room.id = old.source_room_id)
      or not exists (select 1 from public.rooms room where room.id = old.destination_room_id)
    ) then
    raise exception using errcode = 'P0001', message = 'Peminjaman tidak dapat direvisi karena barang atau ruangannya sudah dihapus. Buat pengajuan baru dengan data yang tersedia.';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_revision_after_room_deletion() from public;

drop trigger if exists a_prevent_revision_after_room_deletion on public.room_bookings;
create trigger a_prevent_revision_after_room_deletion
before update of status on public.room_bookings
for each row execute function public.prevent_revision_after_room_deletion();

drop trigger if exists a_prevent_revision_after_room_deletion on public.damage_tickets;
create trigger a_prevent_revision_after_room_deletion
before update of status on public.damage_tickets
for each row execute function public.prevent_revision_after_room_deletion();

drop trigger if exists a_prevent_revision_after_room_deletion on public.room_item_loans;
create trigger a_prevent_revision_after_room_deletion
before update of status on public.room_item_loans
for each row execute function public.prevent_revision_after_room_deletion();
