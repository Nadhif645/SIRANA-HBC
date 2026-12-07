-- Kepala Sekolah dapat mengubah pengaturan stok dan mengarsipkan/memulihkan barang.
-- Pengajuan pengadaan dan penghapusan permanen tetap dibatasi pada peran sebelumnya.
drop policy if exists room_inventory_items_manager_update on public.room_inventory_items;
create policy room_inventory_items_manager_update
  on public.room_inventory_items for update to authenticated
  using (public.current_profile_role() in ('admin', 'sarpras', 'kepsek'))
  with check (public.current_profile_role() in ('admin', 'sarpras', 'kepsek'));

create or replace function public.guard_room_inventory_quantity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.active_damaged_quantity > coalesce(new.quantity, 0) then
    raise exception using errcode = '23514', message = 'Jumlah barang tidak boleh lebih kecil dari jumlah rusak aktif.';
  end if;
  if not new.is_active and new.active_damaged_quantity > 0 then
    raise exception using errcode = '23514', message = 'Barang dengan laporan kerusakan aktif belum dapat diarsipkan.';
  end if;
  if not new.is_active and exists (
    select 1 from public.room_item_loans loan
    where loan.item_id = new.id and loan.status not in ('dikembalikan', 'ditolak')
  ) then
    raise exception using errcode = '23514', message = 'Barang dengan peminjaman aktif belum dapat diarsipkan.';
  end if;
  return new;
end;
$$;

drop policy if exists inventory_stock_history_manager_read on public.inventory_stock_history;
create policy inventory_stock_history_manager_read
  on public.inventory_stock_history for select to authenticated
  using (public.current_profile_role() in ('sarpras', 'admin', 'kepsek'));

alter table public.inventory_stock_history
  drop constraint if exists inventory_stock_history_actor_role_check;
alter table public.inventory_stock_history
  add constraint inventory_stock_history_actor_role_check
  check (actor_role in ('sarpras', 'admin', 'kepsek'));

create or replace function public.save_inventory_stock_settings(
  p_item_id uuid,
  p_quantity integer,
  p_minimum_stock integer,
  p_reason text
)
returns public.inventory_stock_history
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_item public.room_inventory_items;
  after_item public.room_inventory_items;
  history_row public.inventory_stock_history;
  role_name text := public.current_profile_role();
  actor_name_value text;
begin
  if role_name not in ('sarpras', 'admin', 'kepsek') then
    raise exception using errcode = '42501', message = 'Hanya Wakasek Sarpras, Kepala Sekolah, atau Admin yang dapat mengubah pengaturan stok.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan perubahan stok minimal 5 karakter.';
  end if;
  if p_quantity is null or p_minimum_stock is null or p_minimum_stock < 0 then
    raise exception using errcode = '22023', message = 'Qty awal dan batas minimum harus berupa bilangan bulat yang valid.';
  end if;

  select item.* into before_item
  from public.room_inventory_items item
  where item.id = p_item_id and item.is_active
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Barang tidak ditemukan atau sudah diarsipkan.';
  end if;
  if p_quantity < before_item.active_damaged_quantity + before_item.active_loaned_quantity then
    raise exception using errcode = '23514', message = 'Qty awal tidak boleh kurang dari jumlah barang rusak dan dipinjam aktif.';
  end if;
  if before_item.quantity = p_quantity and before_item.minimum_stock = p_minimum_stock then
    raise exception using errcode = '22023', message = 'Tidak ada perubahan pengaturan stok untuk disimpan.';
  end if;

  update public.room_inventory_items item
  set quantity = p_quantity, minimum_stock = p_minimum_stock, updated_at = now()
  where item.id = p_item_id
  returning item.* into after_item;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  actor_name_value := coalesce(actor_name_value, 'Pengguna');

  insert into public.inventory_stock_history (
    item_id, item_name, quantity_before, quantity_after,
    minimum_stock_before, minimum_stock_after, reason,
    actor_id, actor_name, actor_role
  ) values (
    after_item.id, after_item.name, coalesce(before_item.quantity, 0), coalesce(after_item.quantity, 0),
    before_item.minimum_stock, after_item.minimum_stock, btrim(p_reason),
    auth.uid(), actor_name_value, role_name
  ) returning * into history_row;
  return history_row;
end;
$$;
revoke all on function public.save_inventory_stock_settings(uuid, integer, integer, text) from public;
grant execute on function public.save_inventory_stock_settings(uuid, integer, integer, text) to authenticated;
