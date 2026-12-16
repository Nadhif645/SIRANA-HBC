drop policy if exists inventory_procurement_sarpras_insert
  on public.inventory_procurement_requests;

create policy inventory_procurement_sarpras_insert
  on public.inventory_procurement_requests for insert to authenticated
  with check (
    public.current_profile_role() = 'sarpras'
    and requested_by = auth.uid()
    and status = 'menunggu_kepsek'
    and exists (
      select 1 from public.room_inventory_items as item
      where item.id = item_id and item.is_active and item.quantity_current is not null
        and item.minimum_stock > 0 and item.quantity_current <= item.minimum_stock
        and stock_at_request = item.quantity_current
        and minimum_stock_at_request = item.minimum_stock
    )
  );
