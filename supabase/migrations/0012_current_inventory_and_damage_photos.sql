alter table public.room_inventory_items
  add column if not exists quantity_current integer;

update public.room_inventory_items
set quantity_current = case
  when quantity is null then null
  else greatest(0, quantity - active_damaged_quantity)
end
where quantity_current is null;

alter table public.room_inventory_items
  drop constraint if exists room_inventory_items_quantity_current_bounds;
alter table public.room_inventory_items
  add constraint room_inventory_items_quantity_current_bounds check (
    (quantity is null and quantity_current is null)
    or (
      quantity is not null
      and quantity_current is not null
      and quantity_current >= 0
      and quantity_current <= quantity
    )
  );

create or replace function public.sync_room_inventory_current_quantity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.quantity is null then
    new.quantity_current := null;
  else
    new.quantity_current := greatest(0, new.quantity - coalesce(new.active_damaged_quantity, 0));
  end if;
  return new;
end;
$$;

drop trigger if exists room_inventory_items_sync_current_quantity on public.room_inventory_items;
create trigger room_inventory_items_sync_current_quantity
before insert or update of quantity, active_damaged_quantity
on public.room_inventory_items
for each row execute function public.sync_room_inventory_current_quantity();

alter table public.damage_tickets
  add column if not exists photo_urls text[] not null default '{}';

update public.damage_tickets
set photo_urls = array[photo_url]
where photo_url is not null and cardinality(photo_urls) = 0;

alter table public.damage_tickets
  drop constraint if exists damage_tickets_photo_urls_limit;
alter table public.damage_tickets
  add constraint damage_tickets_photo_urls_limit check (
    cardinality(photo_urls) <= 10
    and (cardinality(photo_urls) = 0 or (photo_url is not null and photo_url = photo_urls[1]))
  );

create or replace function public.release_damage_inventory_on_ticket_delete()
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
      raise exception using errcode = '23514', message = 'Jumlah rusak aktif pada dataset tidak konsisten.';
    end if;
  end if;
  return old;
end;
$$;

drop trigger if exists damage_tickets_release_inventory_on_delete on public.damage_tickets;
create trigger damage_tickets_release_inventory_on_delete
after delete on public.damage_tickets
for each row execute function public.release_damage_inventory_on_ticket_delete();

drop policy if exists damage_photos_read_authorized on storage.objects;
create policy damage_photos_read_authorized
  on storage.objects for select to authenticated
  using (
    bucket_id = 'damage-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        public.current_profile_role() in ('sarpras', 'kepsek', 'admin')
        and exists (
          select 1 from public.damage_tickets as t
          where t.photo_url = name or name = any(t.photo_urls)
        )
      )
    )
  );

drop policy if exists damage_photos_delete_unlinked_own on storage.objects;
create policy damage_photos_delete_unlinked_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'damage-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.current_profile_role() = 'admin'
    )
    and not exists (
      select 1 from public.damage_tickets as t
      where t.photo_url = name or name = any(t.photo_urls)
    )
  );
