-- Remove the duplicate post-delete inventory release. Migration 0011 already
-- adjusts inventory in track_damage_ticket_inventory before a ticket delete.
drop trigger if exists damage_tickets_release_inventory_on_delete on public.damage_tickets;
drop function if exists public.release_damage_inventory_on_ticket_delete();

alter table public.damage_tickets
  add column if not exists is_archived boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null,
  add column if not exists archive_reason text;

create table if not exists public.damage_ticket_audit (
  id bigint generated always as identity primary key,
  ticket_id uuid not null,
  ticket_number text not null,
  action text not null check (action in ('created', 'updated', 'status_changed', 'archived', 'restored', 'deleted')),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text,
  reason text,
  before_data jsonb,
  after_data jsonb,
  occurred_at timestamptz not null default now()
);

create index if not exists damage_ticket_audit_ticket_time_idx
  on public.damage_ticket_audit (ticket_id, occurred_at desc);
create index if not exists damage_ticket_audit_time_idx
  on public.damage_ticket_audit (occurred_at desc);

alter table public.damage_ticket_audit enable row level security;
revoke all on public.damage_ticket_audit from anon, authenticated;
grant select on public.damage_ticket_audit to authenticated;
grant usage, select on sequence public.damage_ticket_audit_id_seq to authenticated;
drop policy if exists damage_ticket_audit_staff_read on public.damage_ticket_audit;
create policy damage_ticket_audit_staff_read
  on public.damage_ticket_audit for select to authenticated
  using (public.current_profile_role() in ('admin', 'sarpras', 'kepsek'));

create or replace function public.audit_damage_ticket_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_snapshot jsonb;
  after_snapshot jsonb;
  audit_action text;
  audit_reason text;
begin
  if tg_op = 'INSERT' then
    after_snapshot := to_jsonb(new);
    audit_action := 'created';
    audit_reason := null;
  elsif tg_op = 'DELETE' then
    before_snapshot := to_jsonb(old);
    audit_action := 'deleted';
    audit_reason := nullif(current_setting('app.damage_ticket_delete_reason', true), '');
  else
    before_snapshot := to_jsonb(old);
    after_snapshot := to_jsonb(new);
    if old.is_archived is distinct from new.is_archived then
      audit_action := case when new.is_archived then 'archived' else 'restored' end;
      audit_reason := nullif(new.archive_reason, '');
    elsif old.status is distinct from new.status then
      audit_action := 'status_changed';
      audit_reason := nullif(new.decision_note, '');
    else
      audit_action := 'updated';
      audit_reason := nullif(new.decision_note, '');
    end if;
  end if;

  insert into public.damage_ticket_audit (
    ticket_id, ticket_number, action, actor_id, actor_role, reason, before_data, after_data
  ) values (
    case when tg_op = 'DELETE' then old.id else new.id end,
    case when tg_op = 'DELETE' then old.ticket_number else new.ticket_number end,
    audit_action,
    auth.uid(),
    public.current_profile_role(),
    audit_reason,
    before_snapshot,
    after_snapshot
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists damage_tickets_audit_changes on public.damage_tickets;
create trigger damage_tickets_audit_changes
after insert or update or delete on public.damage_tickets
for each row execute function public.audit_damage_ticket_changes();

create or replace function public.archive_damage_ticket(
  p_ticket_id uuid,
  p_archive boolean,
  p_reason text default null
)
returns public.damage_tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket public.damage_tickets;
begin
  if public.current_profile_role() not in ('admin', 'sarpras') then
    raise exception using errcode = '42501', message = 'Hanya Admin atau Wakasek Sarpras yang dapat mengarsipkan laporan.';
  end if;
  if p_archive and length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan arsip minimal 5 karakter.';
  end if;

  update public.damage_tickets as t
  set is_archived = p_archive,
      archived_at = case when p_archive then now() else null end,
      archived_by = case when p_archive then auth.uid() else null end,
      archive_reason = case when p_archive then btrim(p_reason) else null end,
      updated_at = now()
  where t.id = p_ticket_id
    and t.status in ('selesai', 'ditolak')
  returning t.* into ticket;

  if not found then
    raise exception using errcode = 'P0002', message = 'Laporan tidak ditemukan atau belum selesai/ditolak.';
  end if;
  return ticket;
end;
$$;
revoke all on function public.archive_damage_ticket(uuid, boolean, text) from public;
grant execute on function public.archive_damage_ticket(uuid, boolean, text) to authenticated;

create or replace function public.admin_delete_damage_tickets(
  p_ticket_ids uuid[],
  p_reason text,
  p_confirmation text
)
returns table(ticket_id uuid, photo_paths text[], report_path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket public.damage_tickets;
  requested_count integer;
  locked_count integer := 0;
  paths text[];
begin
  if public.current_profile_role() <> 'admin' then
    raise exception using errcode = '42501', message = 'Hanya Admin yang dapat menghapus laporan permanen.';
  end if;
  if p_confirmation is distinct from 'DELETE' then
    raise exception using errcode = '22023', message = 'Ketik DELETE persis untuk mengonfirmasi penghapusan permanen.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penghapusan minimal 5 karakter.';
  end if;
  if coalesce(cardinality(p_ticket_ids), 0) = 0 then
    raise exception using errcode = '22023', message = 'Pilih minimal satu laporan untuk dihapus.';
  end if;

  requested_count := cardinality(array(select distinct unnest(p_ticket_ids)));
  perform 1
  from public.damage_tickets as t
  where t.id = any(p_ticket_ids)
    and t.is_archived
    and t.status in ('selesai', 'ditolak')
  for update;
  get diagnostics locked_count = row_count;
  if locked_count <> requested_count then
    raise exception using errcode = 'P0001', message = 'Semua laporan harus sudah diarsipkan dan berstatus selesai atau ditolak sebelum dihapus permanen.';
  end if;

  perform set_config('app.damage_ticket_delete_reason', btrim(p_reason), true);
  for ticket in
    select t.* from public.damage_tickets as t where t.id = any(p_ticket_ids) for update
  loop
    select coalesce(array_agg(distinct p.path), array[]::text[])
      into paths
    from unnest(
      coalesce(ticket.photo_urls, array[]::text[])
      || case when ticket.photo_url is null then array[]::text[] else array[ticket.photo_url] end
    ) as p(path)
    where p.path is not null and p.path <> '';

    delete from public.damage_tickets as t where t.id = ticket.id;
    ticket_id := ticket.id;
    photo_paths := paths;
    report_path := ticket.sarpras_report_path;
    return next;
  end loop;
end;
$$;
revoke all on function public.admin_delete_damage_tickets(uuid[], text, text) from public;
grant execute on function public.admin_delete_damage_tickets(uuid[], text, text) to authenticated;

alter table public.room_inventory_items
  add column if not exists minimum_stock integer not null default 0,
  add column if not exists active_loaned_quantity integer not null default 0;

update public.room_inventory_items as item
set active_damaged_quantity = coalesce((
      select sum(ticket.damaged_quantity)
      from public.damage_tickets as ticket
      where ticket.inventory_item_id = item.id
        and ticket.status not in ('selesai', 'ditolak')
    ), 0),
    active_loaned_quantity = coalesce(item.active_loaned_quantity, 0);

alter table public.room_inventory_items
  drop constraint if exists room_inventory_items_damage_within_quantity,
  add constraint room_inventory_items_damage_within_quantity check (
    active_damaged_quantity >= 0
    and active_loaned_quantity >= 0
    and active_damaged_quantity + active_loaned_quantity <= coalesce(quantity, 0)
  ),
  drop constraint if exists room_inventory_items_quantity_current_bounds,
  add constraint room_inventory_items_quantity_current_bounds check (
    (quantity is null and quantity_current is null)
    or (
      quantity is not null
      and quantity_current is not null
      and quantity_current >= 0
      and quantity_current = quantity - active_damaged_quantity - active_loaned_quantity
    )
  ),
  drop constraint if exists room_inventory_items_minimum_stock_nonnegative,
  add constraint room_inventory_items_minimum_stock_nonnegative check (minimum_stock >= 0);

grant insert (room_id, name, quantity, minimum_stock) on public.room_inventory_items to authenticated;
grant update (name, quantity, minimum_stock, is_active, updated_at) on public.room_inventory_items to authenticated;

create or replace function public.sync_room_inventory_current_quantity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.quantity is null then
    new.quantity_current := null;
  else
    new.quantity_current := new.quantity - coalesce(new.active_damaged_quantity, 0) - coalesce(new.active_loaned_quantity, 0);
  end if;
  return new;
end;
$$;

drop trigger if exists room_inventory_items_sync_current_quantity on public.room_inventory_items;
create trigger room_inventory_items_sync_current_quantity
before insert or update of quantity, active_damaged_quantity, active_loaned_quantity
on public.room_inventory_items
for each row execute function public.sync_room_inventory_current_quantity();

create or replace function public.guard_room_inventory_quantity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(new.active_damaged_quantity, 0) + coalesce(new.active_loaned_quantity, 0) > coalesce(new.quantity, 0) then
    raise exception using errcode = '23514', message = 'Jumlah total tidak boleh kurang dari jumlah rusak dan dipinjam.';
  end if;
  if not new.is_active and (new.active_damaged_quantity > 0 or new.active_loaned_quantity > 0) then
    raise exception using errcode = '23514', message = 'Barang dengan laporan aktif atau peminjaman belum dapat diarsipkan.';
  end if;
  return new;
end;
$$;
drop trigger if exists room_inventory_items_guard_quantity on public.room_inventory_items;
create trigger room_inventory_items_guard_quantity
before update of quantity, is_active on public.room_inventory_items
for each row execute function public.guard_room_inventory_quantity();

create or replace function public.track_damage_ticket_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was_active boolean;
  becomes_active boolean;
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
        and item.quantity_current >= new.damaged_quantity;
      if not found then
        raise exception using errcode = '23514', message = 'Jumlah melebihi stok tersedia atau barang tidak aktif.';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    was_active := old.status not in ('selesai', 'ditolak');
    if old.inventory_item_id is not null and was_active and coalesce(old.damaged_quantity, 0) > 0 then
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
  end if;

  if tg_op = 'UPDATE' then
    if pg_trigger_depth() = 1 and (
      new.room_id is distinct from old.room_id
      or new.inventory_item_id is distinct from old.inventory_item_id
      or new.damaged_quantity is distinct from old.damaged_quantity
    ) then
      raise exception using errcode = '23514', message = 'Ruangan, barang, dan jumlah pada laporan tidak dapat diubah.';
    end if;

    was_active := old.status not in ('selesai', 'ditolak');
    becomes_active := new.status not in ('selesai', 'ditolak');
    if old.inventory_item_id is not null and was_active and not becomes_active then
      update public.room_inventory_items as item
      set active_damaged_quantity = item.active_damaged_quantity - old.damaged_quantity,
          updated_at = now()
      where item.id = old.inventory_item_id and item.active_damaged_quantity >= old.damaged_quantity;
      if not found then
        raise exception using errcode = '23514', message = 'Jumlah rusak aktif pada dataset tidak konsisten.';
      end if;
    elsif old.inventory_item_id is not null and not was_active and becomes_active then
      update public.room_inventory_items as item
      set active_damaged_quantity = item.active_damaged_quantity + new.damaged_quantity,
          updated_at = now()
      where item.id = new.inventory_item_id
        and item.is_active
        and item.quantity_current >= new.damaged_quantity;
      if not found then
        raise exception using errcode = '23514', message = 'Jumlah melebihi stok tersedia atau barang tidak aktif.';
      end if;
    end if;
    return new;
  end if;
  return new;
end;
$$;

create table if not exists public.inventory_procurement_requests (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.room_inventory_items(id) on delete restrict,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  requested_quantity integer not null check (requested_quantity > 0),
  stock_at_request integer not null check (stock_at_request >= 0),
  minimum_stock_at_request integer not null check (minimum_stock_at_request >= 0),
  reason text not null check (length(btrim(reason)) >= 5),
  status text not null default 'menunggu_kepsek'
    check (status in ('menunggu_kepsek', 'disetujui', 'ditolak', 'selesai')),
  decision_note text,
  decided_by uuid references public.profiles(id) on delete set null,
  received_quantity integer check (received_quantity is null or received_quantity > 0),
  received_by uuid references public.profiles(id) on delete set null,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inventory_procurement_status_idx
  on public.inventory_procurement_requests (status, created_at desc);
create unique index if not exists inventory_procurement_one_open_per_item_idx
  on public.inventory_procurement_requests (item_id)
  where status in ('menunggu_kepsek', 'disetujui');

alter table public.inventory_procurement_requests enable row level security;
revoke all on public.inventory_procurement_requests from anon, authenticated;
grant select, insert on public.inventory_procurement_requests to authenticated;
drop policy if exists inventory_procurement_staff_read on public.inventory_procurement_requests;
create policy inventory_procurement_staff_read
  on public.inventory_procurement_requests for select to authenticated
  using (public.current_profile_role() in ('sarpras', 'kepsek', 'admin'));
drop policy if exists inventory_procurement_sarpras_insert on public.inventory_procurement_requests;
create policy inventory_procurement_sarpras_insert
  on public.inventory_procurement_requests for insert to authenticated
  with check (
    public.current_profile_role() in ('sarpras', 'admin')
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

create or replace function public.review_inventory_procurement(
  p_request_id uuid,
  p_approve boolean,
  p_note text default null
)
returns public.inventory_procurement_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.inventory_procurement_requests;
begin
  if public.current_profile_role() <> 'kepsek' then
    raise exception using errcode = '42501', message = 'Hanya Kepala Sekolah yang dapat meninjau rekomendasi pengadaan.';
  end if;
  if not p_approve and length(btrim(coalesce(p_note, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penolakan minimal 5 karakter.';
  end if;
  update public.inventory_procurement_requests as r
  set status = case when p_approve then 'disetujui' else 'ditolak' end,
      decision_note = nullif(btrim(coalesce(p_note, '')), ''),
      decided_by = auth.uid(), updated_at = now()
  where r.id = p_request_id and r.status = 'menunggu_kepsek'
  returning r.* into request;
  if not found then
    raise exception using errcode = 'P0002', message = 'Usulan tidak ditemukan atau sudah ditinjau.';
  end if;
  return request;
end;
$$;
revoke all on function public.review_inventory_procurement(uuid, boolean, text) from public;
grant execute on function public.review_inventory_procurement(uuid, boolean, text) to authenticated;

create or replace function public.complete_inventory_procurement(
  p_request_id uuid,
  p_received_quantity integer
)
returns public.inventory_procurement_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.inventory_procurement_requests;
  item public.room_inventory_items;
begin
  if public.current_profile_role() not in ('sarpras', 'admin') then
    raise exception using errcode = '42501', message = 'Hanya Sarpras yang dapat mencatat barang pengadaan diterima.';
  end if;
  if p_received_quantity is null or p_received_quantity < 1 then
    raise exception using errcode = '22023', message = 'Jumlah diterima harus minimal 1.';
  end if;
  select r.* into request from public.inventory_procurement_requests as r
  where r.id = p_request_id and r.status = 'disetujui' for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Usulan yang disetujui tidak ditemukan.';
  end if;
  update public.room_inventory_items as i
  set quantity = coalesce(i.quantity, 0) + p_received_quantity, updated_at = now()
  where i.id = request.item_id and i.is_active
  returning i.* into item;
  if not found then
    raise exception using errcode = 'P0002', message = 'Barang tidak ditemukan atau sudah diarsipkan.';
  end if;
  update public.inventory_procurement_requests as r
  set status = 'selesai', received_quantity = p_received_quantity,
      received_by = auth.uid(), received_at = now(), updated_at = now()
  where r.id = request.id returning r.* into request;
  return request;
end;
$$;
revoke all on function public.complete_inventory_procurement(uuid, integer) from public;
grant execute on function public.complete_inventory_procurement(uuid, integer) to authenticated;

create table if not exists public.room_item_loans (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.room_inventory_items(id) on delete restrict,
  source_room_id uuid not null references public.rooms(id) on delete restrict,
  destination_room_id uuid not null references public.rooms(id) on delete restrict,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  reason text not null check (length(btrim(reason)) >= 5),
  expected_return_date date not null,
  status text not null default 'diajukan'
    check (status in ('diajukan', 'verifikasi_sarpras', 'menunggu_kepsek', 'disetujui', 'ditolak', 'dipinjam', 'menunggu_verifikasi_kembali', 'dikembalikan')),
  sarpras_note text,
  decision_note text,
  recommended_by uuid references public.profiles(id) on delete set null,
  decided_by uuid references public.profiles(id) on delete set null,
  returned_at timestamptz,
  return_verified_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint room_item_loans_distinct_rooms check (source_room_id <> destination_room_id)
);
create index if not exists room_item_loans_requester_idx
  on public.room_item_loans (requested_by, created_at desc);
create index if not exists room_item_loans_status_idx
  on public.room_item_loans (status, created_at desc);

alter table public.room_item_loans enable row level security;
revoke all on public.room_item_loans from anon, authenticated;
grant select, insert on public.room_item_loans to authenticated;
drop policy if exists room_item_loans_read_authorized on public.room_item_loans;
create policy room_item_loans_read_authorized
  on public.room_item_loans for select to authenticated
  using (requested_by = auth.uid() or public.current_profile_role() in ('sarpras', 'kepsek', 'admin'));
drop policy if exists room_item_loans_guru_insert on public.room_item_loans;
create policy room_item_loans_guru_insert
  on public.room_item_loans for insert to authenticated
  with check (
    requested_by = auth.uid()
    and public.current_profile_role() = 'guru'
    and status = 'diajukan'
    and exists (
      select 1 from public.room_inventory_items as item
      where item.id = item_id and item.room_id = source_room_id and item.is_active
        and item.quantity_current >= quantity
    )
    and exists (select 1 from public.rooms as r where r.id = destination_room_id and not r.is_archived)
  );

create or replace function public.track_room_item_loan_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status and new.status = 'dipinjam' then
    update public.room_inventory_items as item
    set active_loaned_quantity = item.active_loaned_quantity + new.quantity, updated_at = now()
    where item.id = new.item_id and item.is_active and item.quantity_current >= new.quantity;
    if not found then
      raise exception using errcode = '23514', message = 'Stok tersedia tidak cukup untuk peminjaman ini.';
    end if;
  elsif old.status = 'menunggu_verifikasi_kembali' and new.status = 'dikembalikan' then
    update public.room_inventory_items as item
    set active_loaned_quantity = item.active_loaned_quantity - old.quantity, updated_at = now()
    where item.id = old.item_id and item.active_loaned_quantity >= old.quantity;
    if not found then
      raise exception using errcode = '23514', message = 'Jumlah peminjaman aktif pada dataset tidak konsisten.';
    end if;
    new.returned_at := now();
    new.return_verified_by := auth.uid();
  end if;
  return new;
end;
$$;
drop trigger if exists room_item_loans_track_stock on public.room_item_loans;
create trigger room_item_loans_track_stock
before update of status on public.room_item_loans
for each row execute function public.track_room_item_loan_stock();

create or replace function public.transition_room_item_loan(
  p_loan_id uuid,
  p_next_status text,
  p_note text default null
)
returns public.room_item_loans
language plpgsql
security definer
set search_path = ''
as $$
declare
  loan public.room_item_loans;
  role_name text := public.current_profile_role();
  allowed boolean := false;
begin
  select l.* into loan from public.room_item_loans as l where l.id = p_loan_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Pengajuan peminjaman tidak ditemukan.';
  end if;

  allowed :=
    (role_name = 'sarpras' and loan.status = 'diajukan' and p_next_status in ('verifikasi_sarpras', 'ditolak'))
    or (role_name = 'sarpras' and loan.status = 'verifikasi_sarpras' and p_next_status in ('menunggu_kepsek', 'ditolak'))
    or (role_name = 'kepsek' and loan.status = 'menunggu_kepsek' and p_next_status in ('disetujui', 'ditolak'))
    or (role_name = 'sarpras' and loan.status = 'disetujui' and p_next_status = 'dipinjam')
    or (role_name = 'guru' and loan.requested_by = auth.uid() and loan.status = 'dipinjam' and p_next_status = 'menunggu_verifikasi_kembali')
    or (role_name = 'sarpras' and loan.status = 'menunggu_verifikasi_kembali' and p_next_status = 'dikembalikan');
  if not allowed then
    raise exception using errcode = '42501', message = 'Perubahan status peminjaman tidak diizinkan untuk peran atau tahap ini.';
  end if;
  if p_next_status = 'ditolak' and length(btrim(coalesce(p_note, ''))) < 5 then
    raise exception using errcode = '22023', message = 'Alasan penolakan minimal 5 karakter.';
  end if;

  update public.room_item_loans as l
  set status = p_next_status,
      sarpras_note = case when role_name = 'sarpras' then nullif(btrim(coalesce(p_note, '')), '') else l.sarpras_note end,
      decision_note = case when p_next_status = 'ditolak' then btrim(p_note) else l.decision_note end,
      recommended_by = case when p_next_status = 'menunggu_kepsek' then auth.uid() else l.recommended_by end,
      decided_by = case when role_name = 'kepsek' then auth.uid() else l.decided_by end,
      updated_at = now()
  where l.id = p_loan_id
  returning l.* into loan;
  return loan;
end;
$$;
revoke all on function public.transition_room_item_loan(uuid, text, text) from public;
grant execute on function public.transition_room_item_loan(uuid, text, text) to authenticated;
