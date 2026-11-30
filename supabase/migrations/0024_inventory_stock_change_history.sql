create table if not exists public.inventory_stock_history (
  id bigint generated always as identity primary key,
  item_id uuid references public.room_inventory_items(id) on delete set null,
  item_name text not null,
  quantity_before integer not null,
  quantity_after integer not null,
  minimum_stock_before integer not null,
  minimum_stock_after integer not null,
  reason text not null check (length(btrim(reason)) >= 5),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  actor_role text not null check (actor_role in ('sarpras', 'admin')),
  occurred_at timestamptz not null default now(),
  is_archived boolean not null default false,
  archived_at timestamptz,
  archived_by uuid references public.profiles(id) on delete set null,
  archive_reason text
);
create index if not exists inventory_stock_history_latest_idx
  on public.inventory_stock_history (occurred_at desc);
create index if not exists inventory_stock_history_archive_idx
  on public.inventory_stock_history (is_archived, occurred_at desc);

alter table public.inventory_stock_history enable row level security;
revoke all on public.inventory_stock_history from anon, authenticated;
grant select on public.inventory_stock_history to authenticated;
drop policy if exists inventory_stock_history_manager_read on public.inventory_stock_history;
create policy inventory_stock_history_manager_read
  on public.inventory_stock_history for select to authenticated
  using (public.current_profile_role() in ('sarpras', 'admin'));

create table if not exists public.inventory_stock_history_audit (
  id bigint generated always as identity primary key,
  history_id bigint not null,
  action text not null check (action in ('archived', 'restored', 'deleted')),
  reason text not null check (length(btrim(reason)) >= 5),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  before_data jsonb not null,
  after_data jsonb,
  occurred_at timestamptz not null default now()
);
create index if not exists inventory_stock_history_audit_latest_idx
  on public.inventory_stock_history_audit (history_id, occurred_at desc);

alter table public.inventory_stock_history_audit enable row level security;
revoke all on public.inventory_stock_history_audit from anon, authenticated;
grant select on public.inventory_stock_history_audit to authenticated;
drop policy if exists inventory_stock_history_audit_admin_read on public.inventory_stock_history_audit;
create policy inventory_stock_history_audit_admin_read
  on public.inventory_stock_history_audit for select to authenticated
  using (public.current_profile_role() = 'admin');

revoke update (quantity, minimum_stock) on public.room_inventory_items from authenticated;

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
  if role_name not in ('sarpras', 'admin') then
    raise exception using errcode = '42501', message = 'Hanya Wakasek Sarpras atau Admin yang dapat mengubah pengaturan stok.';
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
  set quantity = p_quantity,
      minimum_stock = p_minimum_stock,
      updated_at = now()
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

create or replace function public.archive_inventory_stock_history(
  p_history_id bigint,
  p_archive boolean,
  p_reason text
)
returns public.inventory_stock_history
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_row public.inventory_stock_history;
  after_row public.inventory_stock_history;
  actor_name_value text;
  role_name text := public.current_profile_role();
  action_value text := case when p_archive then 'archived' else 'restored' end;
begin
  if role_name not in ('sarpras', 'admin') then
    raise exception using errcode = '42501', message = 'Hanya Wakasek Sarpras atau Admin yang dapat mengarsipkan riwayat stok.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan arsip atau pemulihan minimal 5 karakter.';
  end if;
  select history.* into before_row from public.inventory_stock_history history
  where history.id = p_history_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Riwayat perubahan stok tidak ditemukan.'; end if;
  if before_row.is_archived = p_archive then
    raise exception using errcode = 'P0001', message = 'Status arsip riwayat stok sudah sesuai.';
  end if;

  update public.inventory_stock_history history
  set is_archived = p_archive,
      archived_at = case when p_archive then now() else null end,
      archived_by = case when p_archive then auth.uid() else null end,
      archive_reason = case when p_archive then btrim(p_reason) else null end
  where history.id = p_history_id
  returning history.* into after_row;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  insert into public.inventory_stock_history_audit (
    history_id, action, reason, actor_id, actor_name, actor_role, before_data, after_data
  ) values (
    p_history_id, action_value, btrim(p_reason), auth.uid(), coalesce(actor_name_value, 'Pengguna'), role_name,
    to_jsonb(before_row), to_jsonb(after_row)
  );
  return after_row;
end;
$$;
revoke all on function public.archive_inventory_stock_history(bigint, boolean, text) from public;
grant execute on function public.archive_inventory_stock_history(bigint, boolean, text) to authenticated;

create or replace function public.admin_delete_inventory_stock_history(
  p_history_id bigint,
  p_reason text,
  p_confirmation text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_row public.inventory_stock_history;
  actor_name_value text;
begin
  if public.current_profile_role() <> 'admin' then
    raise exception using errcode = '42501', message = 'Hanya Admin yang dapat menghapus riwayat stok permanen.';
  end if;
  if p_confirmation is distinct from 'DELETE' then
    raise exception using errcode = '22023', message = 'Ketik DELETE persis untuk mengonfirmasi penghapusan permanen.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penghapusan minimal 5 karakter.';
  end if;
  select history.* into before_row from public.inventory_stock_history history
  where history.id = p_history_id and history.is_archived
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'Riwayat harus diarsipkan sebelum dihapus permanen.';
  end if;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  insert into public.inventory_stock_history_audit (
    history_id, action, reason, actor_id, actor_name, actor_role, before_data
  ) values (
    p_history_id, 'deleted', btrim(p_reason), auth.uid(), coalesce(actor_name_value, 'Pengguna'),
    public.current_profile_role(), to_jsonb(before_row)
  );
  delete from public.inventory_stock_history history where history.id = p_history_id;
  return p_history_id;
end;
$$;
revoke all on function public.admin_delete_inventory_stock_history(bigint, text, text) from public;
grant execute on function public.admin_delete_inventory_stock_history(bigint, text, text) to authenticated;

create or replace function public.complete_inventory_procurement(
  p_request_id uuid,
  p_received_quantity integer
)
returns public.inventory_procurement_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.inventory_procurement_requests;
  item_before public.room_inventory_items;
  item_after public.room_inventory_items;
  actor_name_value text;
begin
  if public.current_profile_role() not in ('sarpras', 'admin') then
    raise exception using errcode = '42501', message = 'Hanya Sarpras yang dapat mencatat barang pengadaan diterima.';
  end if;
  if p_received_quantity is null or p_received_quantity < 1 then
    raise exception using errcode = '22023', message = 'Jumlah diterima harus minimal 1.';
  end if;
  select request_row.* into request
  from public.inventory_procurement_requests request_row
  where request_row.id = p_request_id and request_row.status = 'disetujui'
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Usulan yang disetujui tidak ditemukan.';
  end if;

  select inventory.* into item_before
  from public.room_inventory_items inventory
  where inventory.id = request.item_id and inventory.is_active
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Barang tidak ditemukan atau sudah diarsipkan.';
  end if;
  update public.room_inventory_items inventory
  set quantity = coalesce(inventory.quantity, 0) + p_received_quantity,
      updated_at = now()
  where inventory.id = request.item_id
  returning inventory.* into item_after;

  update public.inventory_procurement_requests request_row
  set status = 'selesai', received_quantity = p_received_quantity,
      received_by = auth.uid(), received_at = now(), updated_at = now()
  where request_row.id = request.id returning request_row.* into request;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  insert into public.inventory_stock_history (
    item_id, item_name, quantity_before, quantity_after,
    minimum_stock_before, minimum_stock_after, reason,
    actor_id, actor_name, actor_role
  ) values (
    item_after.id, item_after.name, coalesce(item_before.quantity, 0), coalesce(item_after.quantity, 0),
    item_before.minimum_stock, item_after.minimum_stock,
    format('Penerimaan pengadaan, %s unit diterima.', p_received_quantity),
    auth.uid(), coalesce(actor_name_value, 'Pengguna'), public.current_profile_role()
  );
  return request;
end;
$$;
revoke all on function public.complete_inventory_procurement(uuid, integer) from public;
grant execute on function public.complete_inventory_procurement(uuid, integer) to authenticated;
