alter table public.room_bookings
  add column if not exists revision_declined_at timestamptz;
alter table public.damage_tickets
  add column if not exists revision_declined_at timestamptz;
alter table public.room_item_loans
  add column if not exists revision_declined_at timestamptz;
alter table public.inventory_procurement_requests
  add column if not exists revision_declined_at timestamptz;

create or replace function public.track_damage_ticket_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was_active boolean;
  becomes_active boolean;
  quantity_delta integer;
begin
  if tg_op = 'INSERT' then
    if new.room_id is null or new.damaged_quantity is null or new.damaged_quantity < 1 then
      raise exception using errcode = '23514', message = 'Ruangan dan jumlah barang rusak wajib diisi.';
    end if;
    if new.inventory_item_id is not null then
      update public.room_inventory_items as item
      set active_damaged_quantity = item.active_damaged_quantity + new.damaged_quantity,
          updated_at = now()
      where item.id = new.inventory_item_id
        and item.room_id = new.room_id
        and item.is_active
        and item.quantity is not null
        and item.quantity - item.active_damaged_quantity >= new.damaged_quantity;
      if not found then
        raise exception using errcode = '23514', message = 'Jumlah yang dilaporkan melebihi stok tersedia atau barang tidak aktif.';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if pg_trigger_depth() = 1 and (
      new.room_id is distinct from old.room_id
      or new.inventory_item_id is distinct from old.inventory_item_id
    ) then
      raise exception using errcode = '23514', message = 'Ruangan dan barang pada laporan tidak dapat diubah.';
    end if;

    was_active := old.status not in ('selesai', 'ditolak');
    becomes_active := new.status not in ('selesai', 'ditolak');
    quantity_delta := coalesce(new.damaged_quantity, 0) - coalesce(old.damaged_quantity, 0);

    if old.inventory_item_id is not null and was_active and becomes_active and quantity_delta <> 0 then
      update public.room_inventory_items as item
      set active_damaged_quantity = item.active_damaged_quantity + quantity_delta,
          updated_at = now()
      where item.id = old.inventory_item_id
        and item.active_damaged_quantity + quantity_delta >= 0
        and item.quantity - item.active_damaged_quantity >= quantity_delta;
      if not found then
        raise exception using errcode = '23514', message = 'Jumlah rusak melebihi stok tersedia atau data stok tidak konsisten.';
      end if;
    elsif old.inventory_item_id is not null and was_active and not becomes_active then
      update public.room_inventory_items as item
      set active_damaged_quantity = item.active_damaged_quantity - old.damaged_quantity,
          updated_at = now()
      where item.id = old.inventory_item_id
        and item.active_damaged_quantity >= old.damaged_quantity;
      if not found then
        raise exception using errcode = '23514', message = 'Jumlah rusak aktif pada dataset tidak konsisten.';
      end if;
    elsif old.inventory_item_id is not null and not was_active and becomes_active then
      update public.room_inventory_items as item
      set active_damaged_quantity = item.active_damaged_quantity + new.damaged_quantity,
          updated_at = now()
      where item.id = new.inventory_item_id
        and item.is_active
        and item.quantity is not null
        and item.quantity - item.active_damaged_quantity >= new.damaged_quantity;
      if not found then
        raise exception using errcode = '23514', message = 'Jumlah rusak aktif melebihi stok tersedia.';
      end if;
    end if;
    return new;
  end if;

  return new;
end;
$$;

create or replace function public.update_submission_revision(
  p_kind text,
  p_id uuid,
  p_action text,
  p_values jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  role_name text := public.current_profile_role();
  updated_row jsonb;
  letter_value text;
  photos_value jsonb;
begin
  if p_action not in ('decline', 'revise') then
    raise exception using errcode = '22023', message = 'Tindakan revisi tidak dikenal.';
  end if;

  if p_kind = 'booking' then
    if role_name is distinct from 'guru' then
      raise exception using errcode = '42501', message = 'Hanya pengaju booking yang dapat memilih revisi.';
    end if;
    if p_action = 'decline' then
      update public.room_bookings as b set revision_declined_at = now(), updated_at = now()
      where b.id = p_id and b.requested_by = auth.uid()
        and b.status = 'ditolak'
        and b.revision_declined_at is null and b.created_at > now() - interval '3 days'
      returning jsonb_build_object('kind', p_kind, 'row', to_jsonb(b)) into updated_row;
    else
      letter_value := coalesce(p_values->>'letter_path', '');
      if coalesce(btrim(p_values->>'purpose'), '') = ''
        or (p_values->>'requested_capacity')::integer < 1
        or (p_values->>'start_time')::time >= (p_values->>'end_time')::time then
        raise exception using errcode = '22023', message = 'Tanggal, waktu, kapasitas, dan keperluan booking harus valid.';
      end if;
      update public.room_bookings as b
      set booking_date = (p_values->>'booking_date')::date,
          start_time = (p_values->>'start_time')::time,
          end_time = (p_values->>'end_time')::time,
          requested_capacity = (p_values->>'requested_capacity')::integer,
          purpose = btrim(coalesce(p_values->>'purpose', '')),
          letter_path = case when letter_value = '' then b.letter_path else letter_value end,
          status = 'diajukan_sarpras', sarpras_note = null, decision_note = null,
          rejection_stage = null, recommended_by = null, decided_by = null,
          updated_at = now()
      where b.id = p_id and b.requested_by = auth.uid()
        and b.status = 'ditolak'
        and b.revision_declined_at is null and b.created_at > now() - interval '3 days'
        and (letter_value = '' or split_part(letter_value, '/', 1) = auth.uid()::text)
      returning jsonb_build_object('kind', p_kind, 'row', to_jsonb(b)) into updated_row;
    end if;
  elsif p_kind = 'ticket' then
    if role_name is distinct from 'guru' then
      raise exception using errcode = '42501', message = 'Hanya pengaju laporan yang dapat memilih revisi.';
    end if;
    if p_action = 'decline' then
      update public.damage_tickets as t set revision_declined_at = now(), updated_at = now()
      where t.id = p_id and t.reported_by = auth.uid() and t.status = 'ditolak'
        and not coalesce(t.is_archived, false) and t.revision_declined_at is null
        and t.created_at > now() - interval '3 days'
      returning jsonb_build_object('kind', p_kind, 'row', to_jsonb(t)) into updated_row;
    else
      photos_value := p_values->'photo_urls';
      if coalesce(btrim(p_values->>'title'), '') = ''
        or coalesce(btrim(p_values->>'category'), '') = ''
        or coalesce(btrim(p_values->>'description'), '') = ''
        or (p_values->>'damaged_quantity')::integer < 1 then
        raise exception using errcode = '22023', message = 'Judul, kategori, deskripsi, dan jumlah rusak wajib valid.';
      end if;
      if photos_value is not null and jsonb_array_length(photos_value) = 0 then
        raise exception using errcode = '22023', message = 'Laporan harus memiliki minimal satu foto bukti.';
      end if;
      if photos_value is not null and exists (
        select 1 from jsonb_array_elements_text(photos_value) as photo(path)
        where split_part(photo.path, '/', 1) <> auth.uid()::text
      ) then
        raise exception using errcode = '42501', message = 'Foto revisi harus berasal dari akun pengaju.';
      end if;
      update public.damage_tickets as t
      set title = btrim(coalesce(p_values->>'title', '')),
          category = btrim(coalesce(p_values->>'category', '')),
          description = btrim(coalesce(p_values->>'description', '')),
          damaged_quantity = (p_values->>'damaged_quantity')::integer,
          damage_severity = case when p_values ? 'damage_severity' then nullif(p_values->>'damage_severity', '') else t.damage_severity end,
          photo_urls = case when photos_value is null then t.photo_urls else array(select value from jsonb_array_elements_text(photos_value) as photo(value)) end,
          photo_url = case when photos_value is null then t.photo_url else (select value from jsonb_array_elements_text(photos_value) as photo(value) limit 1) end,
          status = 'diajukan', decision_note = null, rejection_stage = null,
          verified_by = null, field_verified_at = null, decided_by = null, completed_at = null,
          updated_at = now()
      where t.id = p_id and t.reported_by = auth.uid() and t.status = 'ditolak'
        and not coalesce(t.is_archived, false) and t.revision_declined_at is null
        and t.created_at > now() - interval '3 days'
      returning jsonb_build_object('kind', p_kind, 'row', to_jsonb(t)) into updated_row;
    end if;
  elsif p_kind = 'loan' then
    if role_name is distinct from 'guru' then
      raise exception using errcode = '42501', message = 'Hanya pengaju peminjaman yang dapat memilih revisi.';
    end if;
    if p_action = 'decline' then
      update public.room_item_loans as l set revision_declined_at = now(), updated_at = now()
      where l.id = p_id and l.requested_by = auth.uid() and l.status = 'ditolak'
        and l.revision_declined_at is null and l.created_at > now() - interval '3 days'
      returning jsonb_build_object('kind', p_kind, 'row', to_jsonb(l)) into updated_row;
    else
      if (p_values->>'quantity')::integer < 1
        or length(btrim(coalesce(p_values->>'reason', ''))) < 5
        or (p_values->>'source_room_id')::uuid = (p_values->>'destination_room_id')::uuid then
        raise exception using errcode = '22023', message = 'Barang, ruangan, jumlah, dan alasan peminjaman harus valid.';
      end if;
      update public.room_item_loans as l
      set item_id = (p_values->>'item_id')::uuid,
          source_room_id = (p_values->>'source_room_id')::uuid,
          destination_room_id = (p_values->>'destination_room_id')::uuid,
          quantity = (p_values->>'quantity')::integer,
          reason = btrim(coalesce(p_values->>'reason', '')),
          expected_return_date = (p_values->>'expected_return_date')::date,
          status = 'diajukan', sarpras_note = null, decision_note = null,
          recommended_by = null, decided_by = null,
          updated_at = now()
      where l.id = p_id and l.requested_by = auth.uid() and l.status = 'ditolak'
        and l.revision_declined_at is null and l.created_at > now() - interval '3 days'
        and exists (
          select 1 from public.room_inventory_items as i
          where i.id = (p_values->>'item_id')::uuid and i.room_id = (p_values->>'source_room_id')::uuid
            and i.is_active
            and (i.quantity_current >= (p_values->>'quantity')::integer
              or (i.id = l.item_id and l.source_room_id = (p_values->>'source_room_id')::uuid
                and l.quantity = (p_values->>'quantity')::integer))
        )
        and exists (select 1 from public.rooms as r where r.id = (p_values->>'destination_room_id')::uuid and not r.is_archived)
      returning jsonb_build_object('kind', p_kind, 'row', to_jsonb(l)) into updated_row;
    end if;
  elsif p_kind = 'procurement' then
    if role_name is distinct from 'sarpras' then
      raise exception using errcode = '42501', message = 'Hanya Wakasek Sarpras yang dapat memilih revisi pengadaan.';
    end if;
    if p_action = 'decline' then
      update public.inventory_procurement_requests as r set revision_declined_at = now(), updated_at = now()
      where r.id = p_id and r.requested_by = auth.uid() and r.status = 'ditolak'
        and r.revision_declined_at is null and r.created_at > now() - interval '3 days'
      returning jsonb_build_object('kind', p_kind, 'row', to_jsonb(r)) into updated_row;
    else
      if (p_values->>'requested_quantity')::integer < 1
        or length(btrim(coalesce(p_values->>'reason', ''))) < 5 then
        raise exception using errcode = '22023', message = 'Jumlah dan alasan pengadaan harus valid.';
      end if;
      update public.inventory_procurement_requests as r
      set item_id = (p_values->>'item_id')::uuid,
          requested_quantity = (p_values->>'requested_quantity')::integer,
          stock_at_request = i.quantity_current,
          minimum_stock_at_request = i.minimum_stock,
          reason = btrim(coalesce(p_values->>'reason', '')),
          status = 'menunggu_kepsek', decision_note = null, decided_by = null,
          received_quantity = null, received_by = null, received_at = null,
          updated_at = now()
      from public.room_inventory_items as i
      where r.id = p_id and r.requested_by = auth.uid() and r.status = 'ditolak'
        and r.revision_declined_at is null and r.created_at > now() - interval '3 days'
        and i.id = (p_values->>'item_id')::uuid and i.is_active and i.quantity_current is not null
        and (
          (i.minimum_stock > 0 and i.quantity_current <= i.minimum_stock)
          or i.id = r.item_id
        )
      returning jsonb_build_object('kind', p_kind, 'row', to_jsonb(r)) into updated_row;
    end if;
  else
    raise exception using errcode = '22023', message = 'Jenis pengajuan revisi tidak dikenal.';
  end if;

  if updated_row is null then
    raise exception using errcode = 'P0002', message = 'Pengajuan tidak ditemukan, sudah ditinjau, melewati batas 3 hari, atau revisi sudah ditutup.';
  end if;
  return updated_row;
end;
$$;

revoke all on function public.update_submission_revision(text, uuid, text, jsonb) from public;
grant execute on function public.update_submission_revision(text, uuid, text, jsonb) to authenticated;
