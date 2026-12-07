-- Riwayat stok juga mencatat arsip, pemulihan, dan penghapusan permanen barang.
alter table public.inventory_stock_history
  add column if not exists action text not null default 'stock_updated';
alter table public.inventory_stock_history
  drop constraint if exists inventory_stock_history_action_check;
alter table public.inventory_stock_history
  add constraint inventory_stock_history_action_check
  check (action in ('stock_updated', 'archived', 'restored', 'deleted'));

create or replace function public.set_inventory_item_archive(
  p_item_id uuid,
  p_archive boolean,
  p_reason text
)
returns public.inventory_stock_history
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_row public.room_inventory_items;
  history_row public.inventory_stock_history;
  role_name text := public.current_profile_role();
  actor_name_value text;
begin
  if role_name not in ('admin', 'sarpras', 'kepsek') then
    raise exception using errcode = '42501', message = 'Hanya Admin, Wakasek Sarpras, atau Kepala Sekolah yang dapat mengarsipkan atau memulihkan barang.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan arsip atau pemulihan minimal 5 karakter.';
  end if;

  select item.* into item_row
  from public.room_inventory_items item
  where item.id = p_item_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Barang tidak ditemukan.';
  end if;
  if item_row.is_active = (not p_archive) then
    raise exception using errcode = 'P0001', message = 'Status arsip barang sudah sesuai.';
  end if;

  update public.room_inventory_items item
  set is_active = not p_archive, updated_at = now()
  where item.id = p_item_id;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  insert into public.inventory_stock_history (
    item_id, item_name, quantity_before, quantity_after,
    minimum_stock_before, minimum_stock_after, reason, actor_id,
    actor_name, actor_role, action
  ) values (
    item_row.id, item_row.name, coalesce(item_row.quantity, 0), coalesce(item_row.quantity, 0),
    item_row.minimum_stock, item_row.minimum_stock, btrim(p_reason), auth.uid(),
    coalesce(actor_name_value, 'Pengguna'), role_name,
    case when p_archive then 'archived' else 'restored' end
  ) returning * into history_row;

  return history_row;
end;
$$;
revoke all on function public.set_inventory_item_archive(uuid, boolean, text) from public;
grant execute on function public.set_inventory_item_archive(uuid, boolean, text) to authenticated;

create or replace function public.admin_delete_archived_inventory_item(
  p_item_id uuid,
  p_reason text
)
returns public.inventory_stock_history
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_row public.room_inventory_items;
  history_row public.inventory_stock_history;
  actor_name_value text;
begin
  if public.current_profile_role() <> 'admin' then
    raise exception using errcode = '42501', message = 'Hanya Admin yang dapat menghapus barang secara permanen.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penghapusan minimal 5 karakter.';
  end if;

  select item.* into item_row
  from public.room_inventory_items item
  where item.id = p_item_id and not item.is_active
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Barang tidak ditemukan atau belum diarsipkan.';
  end if;
  if item_row.active_damaged_quantity > 0 or item_row.active_loaned_quantity > 0 then
    raise exception using errcode = '23514', message = 'Barang yang masih memiliki kerusakan atau peminjaman aktif tidak dapat dihapus.';
  end if;
  if exists (select 1 from public.room_item_loans loan where loan.item_id = p_item_id)
     or exists (select 1 from public.inventory_procurement_requests request where request.item_id = p_item_id) then
    raise exception using errcode = '23503', message = 'Barang memiliki riwayat peminjaman atau pengadaan yang harus dipertahankan.';
  end if;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  insert into public.inventory_stock_history (
    item_id, item_name, quantity_before, quantity_after,
    minimum_stock_before, minimum_stock_after, reason, actor_id,
    actor_name, actor_role, action
  ) values (
    item_row.id, item_row.name, coalesce(item_row.quantity, 0), coalesce(item_row.quantity, 0),
    item_row.minimum_stock, item_row.minimum_stock, btrim(p_reason), auth.uid(),
    coalesce(actor_name_value, 'Pengguna'), 'admin', 'deleted'
  ) returning * into history_row;

  delete from public.room_inventory_items item where item.id = p_item_id;
  update public.inventory_stock_history history
  set item_id = null
  where history.id = history_row.id
  returning history.* into history_row;
  return history_row;
end;
$$;
revoke all on function public.admin_delete_archived_inventory_item(uuid, text) from public;
grant execute on function public.admin_delete_archived_inventory_item(uuid, text) to authenticated;
