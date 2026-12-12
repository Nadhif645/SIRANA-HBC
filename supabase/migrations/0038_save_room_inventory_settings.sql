-- Simpan seluruh perubahan barang satu ruangan dan buat satu riwayat per barang secara atomik.
create or replace function public.save_room_inventory_stock_settings(
  p_room_id uuid,
  p_changes jsonb,
  p_reason text
)
returns setof public.inventory_stock_history
language plpgsql
security definer
set search_path = ''
as $$
declare
  role_name text := public.current_profile_role();
  actor_name_value text;
  requested_change jsonb;
  item_id_value uuid;
  quantity_value integer;
  minimum_stock_value integer;
  before_item public.room_inventory_items;
  after_item public.room_inventory_items;
  history_row public.inventory_stock_history;
begin
  if role_name is null or role_name not in ('admin', 'sarpras', 'kepsek') then
    raise exception using errcode = '42501', message = 'Akses untuk mengubah inventaris ruangan ditolak.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan perubahan inventaris minimal 5 karakter.';
  end if;
  if coalesce(jsonb_typeof(p_changes), '') <> 'array' then
    raise exception using errcode = '22023', message = 'Daftar perubahan inventaris tidak valid.';
  end if;
  if jsonb_array_length(p_changes) = 0 then
    raise exception using errcode = '22023', message = 'Tidak ada perubahan inventaris untuk disimpan.';
  end if;
  if exists (
    select entry.value ->> 'item_id'
    from pg_catalog.jsonb_array_elements(p_changes) as entry(value)
    group by entry.value ->> 'item_id'
    having count(*) > 1
  ) then
    raise exception using errcode = '22023', message = 'Barang yang sama tercantum lebih dari sekali dalam perubahan.';
  end if;
  if not exists (
    select 1 from public.rooms room
    where room.id = p_room_id and not room.is_archived
  ) then
    raise exception using errcode = 'P0002', message = 'Ruangan tidak ditemukan atau sudah diarsipkan.';
  end if;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  actor_name_value := coalesce(actor_name_value, 'Pengguna');

  for requested_change in
    select entry.value from pg_catalog.jsonb_array_elements(p_changes) as entry(value)
  loop
    begin
      item_id_value := (requested_change ->> 'item_id')::uuid;
      quantity_value := (requested_change ->> 'quantity')::integer;
      minimum_stock_value := (requested_change ->> 'minimum_stock')::integer;
    exception when others then
      raise exception using errcode = '22023', message = 'Qty awal atau stok minimum tidak valid.';
    end;

    if quantity_value is null or minimum_stock_value is null or minimum_stock_value < 0 then
      raise exception using errcode = '22023', message = 'Qty awal dan stok minimum harus berupa bilangan bulat yang valid.';
    end if;

    select item.* into before_item
    from public.room_inventory_items item
    where item.id = item_id_value and item.room_id = p_room_id and item.is_active
    for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'Barang tidak aktif atau bukan milik ruangan yang dipilih.';
    end if;
    if quantity_value < before_item.active_damaged_quantity + before_item.active_loaned_quantity then
      raise exception using errcode = '23514', message = 'Qty awal tidak boleh kurang dari jumlah barang rusak dan dipinjam aktif.';
    end if;
    if before_item.quantity = quantity_value and before_item.minimum_stock = minimum_stock_value then
      raise exception using errcode = '22023', message = 'Tidak ada perubahan pada salah satu barang. Muat ulang dataset lalu coba lagi.';
    end if;

    update public.room_inventory_items item
    set quantity = quantity_value,
        minimum_stock = minimum_stock_value,
        updated_at = now()
    where item.id = item_id_value
    returning item.* into after_item;

    insert into public.inventory_stock_history (
      item_id, item_name, quantity_before, quantity_after,
      minimum_stock_before, minimum_stock_after, reason,
      actor_id, actor_name, actor_role, action
    ) values (
      after_item.id, after_item.name, coalesce(before_item.quantity, 0), coalesce(after_item.quantity, 0),
      before_item.minimum_stock, after_item.minimum_stock, btrim(p_reason),
      auth.uid(), actor_name_value, role_name, 'stock_updated'
    ) returning * into history_row;

    return next history_row;
  end loop;
  return;
end;
$$;
revoke all on function public.save_room_inventory_stock_settings(uuid, jsonb, text) from public;
grant execute on function public.save_room_inventory_stock_settings(uuid, jsonb, text) to authenticated;
