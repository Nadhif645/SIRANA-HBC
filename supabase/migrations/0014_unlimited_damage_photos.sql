alter table public.damage_tickets
  drop constraint if exists damage_tickets_photo_urls_limit;

alter table public.damage_tickets
  add constraint damage_tickets_photo_urls_consistent check (
    cardinality(photo_urls) = 0
    or (photo_url is not null and photo_url = photo_urls[1])
  );
