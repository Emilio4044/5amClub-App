-- =====================================================================
--  5amClub Cañadas · Paso 23: lugar de cada clase.
--  El coach indica dónde es la clase (y opcional un link de Google Maps).
--  "sticky" = vale también para las clases siguientes hasta otro lugar.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.class_places (
  class_date date primary key,
  place text not null check (char_length(place) between 1 and 60),
  map_url text check (map_url is null or char_length(map_url) <= 300),
  sticky boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.class_places enable row level security;
drop policy if exists cp_read on public.class_places;
create policy cp_read on public.class_places for select using (public.is_member() or public.is_coach());
drop policy if exists cp_coach on public.class_places;
create policy cp_coach on public.class_places for all using (public.is_coach()) with check (public.is_coach());
grant select, insert, update, delete on public.class_places to authenticated;
notify pgrst, 'reload schema';
