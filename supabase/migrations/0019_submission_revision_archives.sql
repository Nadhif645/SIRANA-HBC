create table if not exists public.submission_revision_archives (
  id bigint generated always as identity primary key,
  submission_kind text not null check (submission_kind in ('ticket', 'booking', 'loan', 'procurement')),
  submission_id uuid not null,
  version_number integer not null check (version_number > 0),
  snapshot jsonb not null,
  archived_at timestamptz not null default now(),
  archived_by uuid references auth.users(id) on delete set null,
  unique (submission_kind, submission_id, version_number)
);

create index if not exists submission_revision_archives_latest_idx
  on public.submission_revision_archives (archived_at desc);

alter table public.submission_revision_archives enable row level security;
revoke all on public.submission_revision_archives from anon, authenticated;
grant select on public.submission_revision_archives to authenticated;

drop policy if exists submission_revision_archives_read_admin on public.submission_revision_archives;
create policy submission_revision_archives_read_admin
  on public.submission_revision_archives for select to authenticated
  using (public.current_profile_role() = 'admin');

create or replace function public.archive_submission_revision_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  kind_value text;
  authorized_revision boolean := false;
begin
  if tg_table_name = 'room_bookings' then
    kind_value := 'booking';
    authorized_revision := old.status = 'ditolak'
      and new.status = 'diajukan_sarpras'
      and old.requested_by = auth.uid()
      and public.current_profile_role() = 'guru';
  elsif tg_table_name = 'damage_tickets' then
    kind_value := 'ticket';
    authorized_revision := old.status = 'ditolak'
      and new.status = 'diajukan'
      and old.reported_by = auth.uid()
      and not coalesce(old.is_archived, false)
      and public.current_profile_role() = 'guru';
  elsif tg_table_name = 'room_item_loans' then
    kind_value := 'loan';
    authorized_revision := old.status = 'ditolak'
      and new.status = 'diajukan'
      and old.requested_by = auth.uid()
      and public.current_profile_role() = 'guru';
  elsif tg_table_name = 'inventory_procurement_requests' then
    kind_value := 'procurement';
    authorized_revision := old.status = 'ditolak'
      and new.status = 'menunggu_kepsek'
      and old.requested_by = auth.uid()
      and public.current_profile_role() = 'sarpras';
  end if;

  if authorized_revision
    and old.revision_declined_at is null
    and new.revision_declined_at is null
    and old.created_at > now() - interval '3 days' then
    insert into public.submission_revision_archives (
      submission_kind, submission_id, version_number, snapshot, archived_by
    ) values (
      kind_value,
      old.id,
      coalesce((
        select max(a.version_number)
        from public.submission_revision_archives as a
        where a.submission_kind = kind_value and a.submission_id = old.id
      ), 0) + 1,
      to_jsonb(old),
      auth.uid()
    );
  end if;

  return new;
end;
$$;

revoke all on function public.archive_submission_revision_before_update() from public, anon, authenticated;

drop trigger if exists room_bookings_archive_revision on public.room_bookings;
create trigger room_bookings_archive_revision
  before update of status on public.room_bookings
  for each row execute function public.archive_submission_revision_before_update();

drop trigger if exists damage_tickets_archive_revision on public.damage_tickets;
create trigger damage_tickets_archive_revision
  before update of status on public.damage_tickets
  for each row execute function public.archive_submission_revision_before_update();

drop trigger if exists room_item_loans_archive_revision on public.room_item_loans;
create trigger room_item_loans_archive_revision
  before update of status on public.room_item_loans
  for each row execute function public.archive_submission_revision_before_update();

drop trigger if exists inventory_procurement_requests_archive_revision on public.inventory_procurement_requests;
create trigger inventory_procurement_requests_archive_revision
  before update of status on public.inventory_procurement_requests
  for each row execute function public.archive_submission_revision_before_update();

create or replace function public.is_revision_archived_attachment(p_kind text, p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (
    public.current_profile_role() = 'admin'
    or split_part(p_path, '/', 1) = auth.uid()::text
  ) and exists (
    select 1 from public.submission_revision_archives as a
    where a.submission_kind = p_kind
      and (
        (p_kind = 'booking' and a.snapshot->>'letter_path' = p_path)
        or (
          p_kind = 'ticket'
          and (
            a.snapshot->>'photo_url' = p_path
            or coalesce(a.snapshot->'photo_urls', '[]'::jsonb) ? p_path
          )
        )
      )
  );
$$;

revoke all on function public.is_revision_archived_attachment(text, text) from public, anon;
grant execute on function public.is_revision_archived_attachment(text, text) to authenticated;

-- Keep historical booking letters readable only by Admin and prevent their deletion.
drop policy if exists booking_letters_read_own_or_reviewers on storage.objects;
create policy booking_letters_read_own_or_reviewers
  on storage.objects for select to authenticated
  using (
    bucket_id = 'booking-letters'
    and (
      (
        (storage.foldername(name))[1] = auth.uid()::text
        and (
          exists (
            select 1 from public.room_bookings as b
            where b.letter_path = name and b.requested_by = auth.uid()
          )
          or not public.is_revision_archived_attachment('booking', name)
        )
      )
      or (
        public.current_profile_role() in ('sarpras', 'kepsek', 'admin')
        and exists (
          select 1 from public.room_bookings as b where b.letter_path = name
        )
      )
      or (
        public.current_profile_role() = 'admin'
        and exists (
          select 1 from public.submission_revision_archives as a
          where a.submission_kind = 'booking'
            and a.snapshot->>'letter_path' = name
        )
      )
    )
  );

drop policy if exists booking_letters_delete_unlinked_own on storage.objects;
create policy booking_letters_delete_unlinked_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'booking-letters'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.room_bookings as b where b.letter_path = name
    )
    and not public.is_revision_archived_attachment('booking', name)
  );

drop policy if exists booking_files_admin_delete on storage.objects;
create policy booking_files_admin_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('booking-letters', 'sarpras-reports')
    and public.current_profile_role() = 'admin'
    and not (
      bucket_id = 'booking-letters'
      and public.is_revision_archived_attachment('booking', name)
    )
  );

-- Historical damage photos can only be read by Admin and remain undeletable.
drop policy if exists damage_photos_read_authorized on storage.objects;
create policy damage_photos_read_authorized
  on storage.objects for select to authenticated
  using (
    bucket_id = 'damage-photos'
    and (
      (
        (storage.foldername(name))[1] = auth.uid()::text
        and (
          exists (
            select 1 from public.damage_tickets as t
            where (t.photo_url = name or name = any(t.photo_urls)) and t.reported_by = auth.uid()
          )
          or not public.is_revision_archived_attachment('ticket', name)
        )
      )
      or (
        public.current_profile_role() in ('sarpras', 'kepsek', 'admin')
        and exists (
          select 1 from public.damage_tickets as t
          where t.photo_url = name or name = any(t.photo_urls)
        )
      )
      or (
        public.current_profile_role() = 'admin'
        and exists (
          select 1 from public.submission_revision_archives as a
          where a.submission_kind = 'ticket'
            and (
              a.snapshot->>'photo_url' = name
              or coalesce(a.snapshot->'photo_urls', '[]'::jsonb) ? name
            )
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
    and not public.is_revision_archived_attachment('ticket', name)
  );
