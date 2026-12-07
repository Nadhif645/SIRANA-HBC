-- Trigger revisi berbagi fungsi untuk tabel dengan skema berbeda; baca field spesifik tabel dari JSON.
create or replace function public.prevent_revision_after_room_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_data jsonb;
  new_data jsonb;
begin
  old_data := to_jsonb(old);
  new_data := to_jsonb(new);
  if tg_table_name = 'room_bookings'
    and old_data->>'status' = 'ditolak'
    and new_data->>'status' = 'diajukan_sarpras'
    and not exists (
      select 1 from public.rooms room
      where room.id = (old_data->>'room_id')::uuid
    ) then
    raise exception using errcode = 'P0001', message = 'Booking tidak dapat direvisi karena ruangannya sudah dihapus. Buat booking baru di ruangan yang tersedia.';
  elsif tg_table_name = 'damage_tickets'
    and old_data->>'status' = 'ditolak'
    and new_data->>'status' = 'diajukan'
    and old_data->>'room_id' is null then
    raise exception using errcode = 'P0001', message = 'Laporan tidak dapat direvisi karena ruangannya sudah dihapus.';
  elsif tg_table_name = 'room_item_loans'
    and old_data->>'status' = 'ditolak'
    and new_data->>'status' = 'diajukan'
    and (
      not exists (
        select 1 from public.room_inventory_items item
        where item.id = (old_data->>'item_id')::uuid
      )
      or not exists (
        select 1 from public.rooms room
        where room.id = (old_data->>'source_room_id')::uuid
      )
      or not exists (
        select 1 from public.rooms room
        where room.id = (old_data->>'destination_room_id')::uuid
      )
    ) then
    raise exception using errcode = 'P0001', message = 'Peminjaman tidak dapat direvisi karena barang atau ruangannya sudah dihapus. Buat pengajuan baru dengan data yang tersedia.';
  end if;

  return new;
end;
$$;
revoke all on function public.prevent_revision_after_room_deletion() from public;
