alter table public.rooms
  add column if not exists floorplan_floor smallint,
  add column if not exists floorplan_position smallint;

update public.rooms
set floorplan_floor = coalesce(
      floorplan_floor,
      case
        when location ~* '(lantai|lt\.?)\s*1\b' then 1
        when location ~* '(lantai|lt\.?)\s*2\b' then 2
        when location ~* '(lantai|lt\.?)\s*3\b' then 3
        when name ~* '(aula|sport hall|perpustakaan)' then 1
        when name ~* '(bahasa|komputer|\mipa\M)' then 3
      end
    ),
    floorplan_position = coalesce(
      floorplan_position,
      case
        when name ~* '(aula|bahasa)' then 1
        when name ~* '(sport hall|komputer)' then 2
        when name ~* '(perpustakaan|\mipa\M)' then 3
      end
    );

alter table public.rooms
  drop constraint if exists rooms_floorplan_floor_valid,
  add constraint rooms_floorplan_floor_valid
    check (floorplan_floor is null or floorplan_floor between 1 and 3),
  drop constraint if exists rooms_floorplan_position_valid,
  add constraint rooms_floorplan_position_valid
    check (floorplan_position is null or floorplan_position between 1 and 3),
  drop constraint if exists rooms_floorplan_pair_valid,
  add constraint rooms_floorplan_pair_valid
    check (floorplan_position is null or floorplan_floor is not null);

create unique index if not exists rooms_floorplan_floor_position_unique
  on public.rooms (floorplan_floor, floorplan_position)
  where floorplan_floor is not null and floorplan_position is not null;
