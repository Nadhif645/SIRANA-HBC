-- Mengarsipkan booking, peminjaman, dan laporan kerusakan secara atomik per daftar.
create or replace function public.archive_workflow_history_batch(
  p_entity_kind text,
  p_record_ids uuid[],
  p_reason text
)
returns setof jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  record_id_value uuid;
  saved_row jsonb;
  requested_count bigint;
  distinct_count bigint;
  processed_count bigint := 0;
begin
  if p_entity_kind not in ('booking', 'loan', 'procurement') then
    raise exception using errcode = '22023', message = 'Jenis riwayat batch hanya mendukung booking, peminjaman, dan pengadaan.';
  end if;
  if coalesce(public.current_profile_role(), '') not in ('sarpras', 'admin') then
    raise exception using errcode = '42501', message = 'Hanya Wakasek Sarpras atau Admin yang dapat mengarsipkan riwayat.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan pengarsipan minimal 5 karakter.';
  end if;
  if coalesce(cardinality(p_record_ids), 0) = 0 or cardinality(p_record_ids) > 100 then
    raise exception using errcode = '22023', message = 'Pilih antara 1 sampai 100 riwayat untuk diarsipkan.';
  end if;

  -- Mencegah satu record diproses lebih dari sekali dalam satu batch.
  select count(*), count(distinct selected.id)
  into requested_count, distinct_count
  from unnest(p_record_ids) as selected(id);
  if requested_count <> distinct_count then
    raise exception using errcode = '22023', message = 'Daftar pilihan berisi ID ganda atau kosong.';
  end if;

  -- Memanggil fungsi arsip satuan agar validasi status dan auditnya tetap konsisten per jenis riwayat.
  for record_id_value in
    select selected.id from unnest(p_record_ids) as selected(id) order by selected.id
  loop
    select public.archive_workflow_history(
      p_entity_kind, record_id_value, true, btrim(p_reason)
    ) into saved_row;
    processed_count := processed_count + 1;
    return next saved_row;
  end loop;

  -- Memastikan seluruh pilihan diproses; kegagalan membatalkan transaksi batch.
  if processed_count <> requested_count then
    raise exception using errcode = 'P0002', message = 'Tidak semua riwayat berhasil dikunci untuk diarsipkan.';
  end if;
  return;
end;
$$;
revoke all on function public.archive_workflow_history_batch(text, uuid[], text) from public;
grant execute on function public.archive_workflow_history_batch(text, uuid[], text) to authenticated;

-- Mengarsipkan beberapa laporan; trigger tiket mencatat audit per laporan.
create or replace function public.archive_damage_tickets_batch(
  p_ticket_ids uuid[],
  p_reason text
)
returns setof public.damage_tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket_id_value uuid;
  ticket_row public.damage_tickets;
  requested_count bigint;
  distinct_count bigint;
  processed_count bigint := 0;
begin
  if coalesce(public.current_profile_role(), '') not in ('admin', 'sarpras') then
    raise exception using errcode = '42501', message = 'Hanya Admin atau Wakasek Sarpras yang dapat mengarsipkan laporan.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan pengarsipan minimal 5 karakter.';
  end if;
  if coalesce(cardinality(p_ticket_ids), 0) = 0 or cardinality(p_ticket_ids) > 100 then
    raise exception using errcode = '22023', message = 'Pilih antara 1 sampai 100 laporan untuk diarsipkan.';
  end if;

  -- Memastikan pilihan unik sebelum fungsi arsip tunggal dipanggil berurutan.
  select count(*), count(distinct selected.id)
  into requested_count, distinct_count
  from unnest(p_ticket_ids) as selected(id);
  if requested_count <> distinct_count then
    raise exception using errcode = '22023', message = 'Daftar laporan pilihan berisi ID ganda atau kosong.';
  end if;

  -- Fungsi arsip tunggal memvalidasi status selesai/ditolak dan memicu audit perubahan.
  for ticket_id_value in
    select selected.id from unnest(p_ticket_ids) as selected(id) order by selected.id
  loop
    select * from public.archive_damage_ticket(ticket_id_value, true, btrim(p_reason)) into ticket_row;
    processed_count := processed_count + 1;
    return next ticket_row;
  end loop;

  -- Jika satu laporan tidak valid, seluruh perubahan dan audit ikut dibatalkan.
  if processed_count <> requested_count then
    raise exception using errcode = 'P0002', message = 'Tidak semua laporan berhasil diarsipkan.';
  end if;
  return;
end;
$$;
revoke all on function public.archive_damage_tickets_batch(uuid[], text) from public;
grant execute on function public.archive_damage_tickets_batch(uuid[], text) to authenticated;

-- Mengarsipkan beberapa entri audit ruangan dengan catatan event untuk setiap entri.
create or replace function public.archive_room_deletion_audit_entries_batch(
  p_audit_ids bigint[],
  p_reason text
)
returns setof jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  audit_id_value bigint;
  saved_row jsonb;
  requested_count bigint;
  distinct_count bigint;
  processed_count bigint := 0;
begin
  if coalesce(public.current_profile_role(), '') not in ('sarpras', 'admin') then
    raise exception using errcode = '42501', message = 'Hanya Sarpras atau Admin yang dapat mengarsipkan daftar penghapusan ruangan.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan pengarsipan minimal 5 karakter.';
  end if;
  if coalesce(cardinality(p_audit_ids), 0) = 0 or cardinality(p_audit_ids) > 100 then
    raise exception using errcode = '22023', message = 'Pilih antara 1 sampai 100 entri untuk diarsipkan.';
  end if;

  -- Memastikan tiap ID audit ruangan hanya diproses satu kali.
  select count(*), count(distinct selected.id)
  into requested_count, distinct_count
  from unnest(p_audit_ids) as selected(id);
  if requested_count <> distinct_count then
    raise exception using errcode = '22023', message = 'Daftar entri audit pilihan berisi ID ganda atau kosong.';
  end if;

  -- Fungsi arsip tunggal menjaga validasi visibilitas dan menulis event audit.
  for audit_id_value in
    select selected.id from unnest(p_audit_ids) as selected(id) order by selected.id
  loop
    select public.archive_room_deletion_audit_entry(
      audit_id_value, true, btrim(p_reason)
    ) into saved_row;
    processed_count := processed_count + 1;
    return next saved_row;
  end loop;

  -- Menggagalkan seluruh batch jika satu entri gagal diarsipkan.
  if processed_count <> requested_count then
    raise exception using errcode = 'P0002', message = 'Tidak semua entri audit ruangan berhasil diarsipkan.';
  end if;
  return;
end;
$$;
revoke all on function public.archive_room_deletion_audit_entries_batch(bigint[], text) from public;
grant execute on function public.archive_room_deletion_audit_entries_batch(bigint[], text) to authenticated;
