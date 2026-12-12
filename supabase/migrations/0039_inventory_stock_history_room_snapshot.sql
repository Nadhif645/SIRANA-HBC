-- Menambahkan snapshot nama ruangan pada riwayat stok agar konteksnya tetap tersimpan.
alter table public.inventory_stock_history
  add column if not exists room_name text;

-- Mengisi nama ruangan untuk riwayat lama yang barangnya masih tertaut.
update public.inventory_stock_history history
set room_name = room.name
from public.room_inventory_items item
join public.rooms room on room.id = item.room_id
where history.item_id = item.id
  and history.room_name is null;

-- Mengambil nama ruangan dari barang saat riwayat baru dibuat tanpa snapshot eksplisit.
create or replace function public.set_inventory_stock_history_room_name()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.room_name is null and new.item_id is not null then
    select room.name into new.room_name
    from public.room_inventory_items item
    join public.rooms room on room.id = item.room_id
    where item.id = new.item_id;
  end if;
  return new;
end;
$$;

-- Menjalankan pengisian snapshot sebelum baris riwayat baru dimasukkan.
drop trigger if exists inventory_stock_history_room_name_snapshot on public.inventory_stock_history;
create trigger inventory_stock_history_room_name_snapshot
before insert on public.inventory_stock_history
for each row execute function public.set_inventory_stock_history_room_name();
