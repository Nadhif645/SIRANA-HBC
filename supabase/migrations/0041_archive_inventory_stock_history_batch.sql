-- Mengarsipkan beberapa riwayat stok sekaligus dengan satu alasan dan satu transaksi.
create or replace function public.archive_inventory_stock_history_batch(
  p_history_ids bigint[],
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
  before_row public.inventory_stock_history;
  after_row public.inventory_stock_history;
  requested_count bigint;
  found_count bigint;
  processed_count bigint := 0;
begin
  if role_name is null or role_name not in ('sarpras', 'admin') then
    raise exception using errcode = '42501', message = 'Hanya Wakasek Sarpras atau Admin yang dapat mengarsipkan riwayat stok.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan pengarsipan minimal 5 karakter.';
  end if;
  if coalesce(cardinality(p_history_ids), 0) = 0 then
    raise exception using errcode = '22023', message = 'Pilih minimal satu riwayat untuk diarsipkan.';
  end if;

  -- Memastikan daftar pilihan tidak berisi ID ganda atau riwayat yang sudah diarsipkan.
  select count(*), count(distinct selected.id) into requested_count, found_count
  from unnest(p_history_ids) as selected(id);
  if requested_count <> found_count then
    raise exception using errcode = '22023', message = 'Daftar riwayat pilihan berisi ID ganda.';
  end if;
  select count(*) into found_count
  from public.inventory_stock_history history
  where history.id = any(p_history_ids) and not history.is_archived;
  if found_count <> requested_count then
    raise exception using errcode = 'P0002', message = 'Sebagian riwayat tidak ditemukan atau sudah diarsipkan. Muat ulang daftar lalu coba lagi.';
  end if;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Pengguna') into actor_name_value
  from public.profiles profile where profile.id = auth.uid();
  actor_name_value := coalesce(actor_name_value, 'Pengguna');

  -- Mengunci dan mengarsipkan setiap baris, sekaligus membuat log audit pasangannya.
  for before_row in
    select history.*
    from public.inventory_stock_history history
    where history.id = any(p_history_ids)
    order by history.id
    for update
  loop
    -- Menolak perubahan status yang terjadi bersamaan agar seluruh batch konsisten.
    if before_row.is_archived then
      raise exception using errcode = 'P0001', message = 'Sebagian riwayat sudah diarsipkan oleh proses lain. Muat ulang daftar lalu coba lagi.';
    end if;

    update public.inventory_stock_history history
    set is_archived = true,
        archived_at = now(),
        archived_by = auth.uid(),
        archive_reason = btrim(p_reason)
    where history.id = before_row.id
    returning history.* into after_row;

    insert into public.inventory_stock_history_audit (
      history_id, action, reason, actor_id, actor_name, actor_role, before_data, after_data
    ) values (
      before_row.id, 'archived', btrim(p_reason), auth.uid(), actor_name_value, role_name,
      to_jsonb(before_row), to_jsonb(after_row)
    );
    processed_count := processed_count + 1;
    return next after_row;
  end loop;

  -- Membatalkan seluruh batch jika ada baris yang hilang sebelum berhasil dikunci.
  if processed_count <> requested_count then
    raise exception using errcode = 'P0002', message = 'Sebagian riwayat tidak ditemukan. Tidak ada perubahan batch yang disimpan.';
  end if;
  return;
end;
$$;
revoke all on function public.archive_inventory_stock_history_batch(bigint[], text) from public;
grant execute on function public.archive_inventory_stock_history_batch(bigint[], text) to authenticated;
