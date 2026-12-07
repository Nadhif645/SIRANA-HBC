-- Keep the existing inventory trigger for INSERT/UPDATE. Its deployed body
-- does not handle DELETE and returns NEW (NULL), which cancels the deletion.
create or replace function public.release_damage_inventory_before_ticket_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.inventory_item_id is not null
    and old.status not in ('selesai', 'ditolak')
    and coalesce(old.damaged_quantity, 0) > 0 then
    update public.room_inventory_items as item
    set active_damaged_quantity = item.active_damaged_quantity - old.damaged_quantity,
        updated_at = now()
    where item.id = old.inventory_item_id
      and item.active_damaged_quantity >= old.damaged_quantity;

    if not found then
      raise exception using errcode = '23514',
        message = 'Jumlah rusak aktif pada dataset tidak konsisten.';
    end if;
  end if;

  return old;
end;
$$;

drop trigger if exists damage_tickets_track_inventory_delete on public.damage_tickets;
create trigger damage_tickets_track_inventory_delete
before delete on public.damage_tickets
for each row execute function public.release_damage_inventory_before_ticket_delete();
