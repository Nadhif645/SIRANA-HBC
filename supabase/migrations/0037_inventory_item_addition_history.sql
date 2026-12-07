alter table public.inventory_stock_history
  drop constraint if exists inventory_stock_history_action_check;
alter table public.inventory_stock_history
  add constraint inventory_stock_history_action_check
  check (action in ('added', 'stock_updated', 'archived', 'restored', 'deleted'));

create or replace function public.add_inventory_item_with_history(
  p_room_id uuid,
  p_name text,
  p_quantity integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role_name text := public.current_profile_role();
  room_row public.rooms;
  item_row public.room_inventory_items;
  history_row public.inventory_stock_history;
  actor_name_value text;
begin
  if role_name is null or role_name not in ('admin', 'sarpras') then
    raise exception using errcode = '42501', message = 'Hanya Admin atau Wakasek Sarpras yang dapat menambahkan barang.';
  end if;
  if p_name is null or length(btrim(p_name)) = 0 then
    raise exception using errcode = '22023', message = 'Nama barang wajib diisi.';
  end if;
  if p_quantity is null or p_quantity < 0 then
    raise exception using errcode = '22023', message = 'Jumlah barang harus berupa bilangan bulat minimal 0.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penambahan barang minimal 5 karakter.';
  end if;

  select room.* into room_row
  from public.rooms room
  where room.id = p_room_id and not room.is_archived
  for share;
  if not found then
    raise exception using errcode = 'P0002', message = 'Ruangan tidak ditemukan atau sudah diarsipkan.';
  end if;

  insert into public.room_inventory_items (room_id, name, quantity)
  values (p_room_id, btrim(p_name), p_quantity)
  returning * into item_row;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();

  insert into public.inventory_stock_history (
    item_id, item_name, quantity_before, quantity_after,
    minimum_stock_before, minimum_stock_after, reason,
    actor_id, actor_name, actor_role, action
  ) values (
    item_row.id, item_row.name, 0, coalesce(item_row.quantity, 0),
    0, coalesce(item_row.minimum_stock, 0), btrim(p_reason),
    auth.uid(), coalesce(actor_name_value, 'Pengguna'), role_name, 'added'
  ) returning * into history_row;

  return jsonb_build_object(
    'item', to_jsonb(item_row),
    'history', to_jsonb(history_row)
  );
end;
$$;
revoke all on function public.add_inventory_item_with_history(uuid, text, integer, text) from public;
grant execute on function public.add_inventory_item_with_history(uuid, text, integer, text) to authenticated;
