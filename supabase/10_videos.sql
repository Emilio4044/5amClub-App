-- =====================================================================
--  5amClub Cañadas · Paso 10: videos de ejercicios (links de YouTube).
--  El coach guarda un link por ejercicio; aparece en todos los workouts
--  donde se use ese ejercicio. Incluye 5 videos para empezar.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.exercise_videos (
  label text primary key,
  url text not null,
  updated_at timestamptz not null default now()
);
alter table public.exercise_videos enable row level security;
drop policy if exists ev_read on public.exercise_videos;
create policy ev_read on public.exercise_videos for select using (public.is_member() or public.is_coach());
drop policy if exists ev_coach on public.exercise_videos;
create policy ev_coach on public.exercise_videos for all using (public.is_coach()) with check (public.is_coach());
grant select, insert, update, delete on public.exercise_videos to authenticated;

insert into public.exercise_videos (label, url) values
  ('Fondos en banco', 'https://www.youtube.com/watch?v=V1K9BFx9OeM'),
  ('Burpees', 'https://www.youtube.com/watch?v=ON3ZKhn-T0Q'),
  ('Sentadillas con salto', 'https://www.youtube.com/watch?v=-kbKBjUU-1A'),
  ('Mountain climbers', 'https://www.youtube.com/watch?v=XWlDAy4_Dvw'),
  ('Plancha', 'https://www.youtube.com/watch?v=nmX0DysvqcQ')
on conflict (label) do nothing;
