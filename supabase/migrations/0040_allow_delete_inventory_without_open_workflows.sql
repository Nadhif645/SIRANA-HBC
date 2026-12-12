-- Menyimpan nama barang pada riwayat sebelum inventaris dihapus permanen.
alter table public.room_item_loans
  add column if not exists item_name_snapshot text;
alter table public.inventory_procurement_requests
  add column if not exists item_name_snapshot text;

-- Mengisi snapshot untuk riwayat lama yang barangnya masih tersedia.
update public.room_item_loans loan
set item_name_snapshot = item.name
from public.room_inventory_items item
where loan.item_id = item.id and loan.item_name_snapshot is null;
update public.inventory_procurement_requests request
set item_name_snapshot = item.name
from public.room_inventory_items item
where request.item_id = item.id and request.item_name_snapshot is null;

-- Mengizinkan Admin menghapus barang arsip hanya jika tidak ada workflow aktif.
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

  if item_row.active_damaged_quantity > 0 or item_row.active_loaned_quantity > 0
     or exists (
       select 1 from public.room_item_loans loan
       where loan.item_id = p_item_id
         and loan.status not in ('dikembalikan', 'ditolak')
     )
     or exists (
       select 1 from public.inventory_procurement_requests request
       where request.item_id = p_item_id
         and request.status in ('menunggu_kepsek', 'disetujui')
     ) then
    raise exception using errcode = 'P0001', message = 'Barang belum dapat dihapus karena masih ada proses peminjaman, kerusakan, atau pengadaan yang belum selesai.';
  end if;

  -- Mempertahankan nama barang di riwayat yang tetap tertaut ke ID lama.
  update public.room_item_loans loan
  set item_name_snapshot = coalesce(loan.item_name_snapshot, item_row.name)
  where loan.item_id = p_item_id;
  update public.inventory_procurement_requests request
  set item_name_snapshot = coalesce(request.item_name_snapshot, item_row.name)
  where request.item_id = p_item_id;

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
