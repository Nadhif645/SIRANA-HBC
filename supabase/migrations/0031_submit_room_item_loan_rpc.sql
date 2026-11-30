create or replace function public.submit_room_item_loan(
  p_item_id uuid,
  p_source_room_id uuid,
  p_destination_room_id uuid,
  p_quantity integer,
  p_reason text,
  p_expected_return_date date
)
returns public.room_item_loans
language plpgsql
security definer
set search_path = ''
as $$
declare
  role_name text := public.current_profile_role();
  item_row public.room_inventory_items;
  source_room public.rooms;
  destination_room public.rooms;
  loan_row public.room_item_loans;
begin
  if role_name is distinct from 'guru' then
    raise exception using errcode = '42501', message = 'Hanya akun Guru aktif yang dapat mengajukan peminjaman.';
  end if;

  if p_quantity is null or p_quantity < 1 then
    raise exception using errcode = '22023', message = 'Jumlah pinjaman minimal 1.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan peminjaman minimal 5 karakter.';
  end if;
  if p_expected_return_date is null then
    raise exception using errcode = '22023', message = 'Tanggal rencana pengembalian wajib diisi.';
  end if;
  if p_source_room_id is not distinct from p_destination_room_id then
    raise exception using errcode = '22023', message = 'Ruangan tujuan harus berbeda dari ruangan asal.';
  end if;

  select * into item_row
  from public.room_inventory_items
  where id = p_item_id
  for update;
  if not found or not item_row.is_active
     or item_row.room_id <> p_source_room_id
     or item_row.quantity_current is null
     or item_row.quantity_current < p_quantity then
    raise exception using errcode = 'P0001', message = 'Barang tidak aktif, bukan berasal dari ruangan yang dipilih, atau stok tersedia tidak mencukupi.';
  end if;

  select * into source_room
  from public.rooms
  where id = p_source_room_id
  for key share;
  if not found or source_room.is_archived then
    raise exception using errcode = 'P0001', message = 'Ruangan asal tidak ditemukan atau sudah diarsipkan.';
  end if;

  select * into destination_room
  from public.rooms
  where id = p_destination_room_id
  for key share;
  if not found or destination_room.is_archived then
    raise exception using errcode = 'P0001', message = 'Ruangan tujuan tidak ditemukan atau sudah diarsipkan.';
  end if;

  insert into public.room_item_loans (
    item_id, source_room_id, destination_room_id, requested_by,
    quantity, reason, expected_return_date, status
  ) values (
    p_item_id, p_source_room_id, p_destination_room_id, auth.uid(),
    p_quantity, btrim(p_reason), p_expected_return_date, 'diajukan'
  )
  returning * into loan_row;

  return loan_row;
end;
$$;

revoke all on function public.submit_room_item_loan(uuid, uuid, uuid, integer, text, date) from public, anon;
grant execute on function public.submit_room_item_loan(uuid, uuid, uuid, integer, text, date) to authenticated;
