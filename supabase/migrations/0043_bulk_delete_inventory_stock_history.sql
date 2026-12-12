-- Menghapus beberapa riwayat stok terarsip secara atomik dengan audit per baris.
create or replace function public.admin_delete_inventory_stock_history_batch(
  p_history_ids bigint[],
  p_reason text,
  p_confirmation text
)
returns setof bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  history_id_value bigint;
  deleted_history_id bigint;
  requested_count bigint;
  distinct_count bigint;
  processed_count bigint := 0;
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
  if coalesce(cardinality(p_history_ids), 0) = 0 or cardinality(p_history_ids) > 100 then
    raise exception using errcode = '22023', message = 'Pilih antara 1 sampai 100 riwayat untuk dihapus.';
  end if;

  -- Menolak ID kosong atau berulang sebelum data apa pun dihapus.
  select count(*), count(distinct selected.id)
  into requested_count, distinct_count
  from unnest(p_history_ids) as selected(id);
  if requested_count <> distinct_count then
    raise exception using errcode = '22023', message = 'Pilihan berisi ID riwayat kosong atau ganda.';
  end if;

  -- Fungsi satuan memvalidasi status arsip dan membuat catatan audit tiap riwayat.
  for history_id_value in
    select selected.id from unnest(p_history_ids) as selected(id) order by selected.id
  loop
    select public.admin_delete_inventory_stock_history(
      history_id_value, btrim(p_reason), p_confirmation
    ) into deleted_history_id;
    processed_count := processed_count + 1;
    return next deleted_history_id;
  end loop;

  -- Membatalkan seluruh batch jika ada satu saja riwayat yang gagal diproses.
  if processed_count <> requested_count then
    raise exception using errcode = 'P0002', message = 'Tidak semua riwayat stok berhasil dihapus.';
  end if;
  return;
end;
$$;
revoke all on function public.admin_delete_inventory_stock_history_batch(bigint[], text, text) from public;
grant execute on function public.admin_delete_inventory_stock_history_batch(bigint[], text, text) to authenticated;
