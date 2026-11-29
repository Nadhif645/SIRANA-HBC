create or replace function public.sync_room_inventory_current_quantity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.quantity is null then
    new.quantity_current := null;
  else
    new.quantity_current := greatest(
      0,
      new.quantity
        - coalesce(new.active_damaged_quantity, 0)
        - coalesce(new.active_loaned_quantity, 0)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists room_inventory_items_sync_current_quantity on public.room_inventory_items;
create trigger room_inventory_items_sync_current_quantity
before insert or update of quantity, active_damaged_quantity, active_loaned_quantity
on public.room_inventory_items
for each row execute function public.sync_room_inventory_current_quantity();

update public.room_inventory_items
set quantity_current = case
  when quantity is null then null
  else greatest(
    0,
    quantity
      - coalesce(active_damaged_quantity, 0)
      - coalesce(active_loaned_quantity, 0)
  )
end;
