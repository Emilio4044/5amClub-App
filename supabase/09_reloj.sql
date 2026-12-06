-- =====================================================================
--  5amClub Cañadas · Paso 9: datos del reloj (pulso, calorías, minutos).
--  Cada miembro anota lo que marca su reloj después de la clase.
--  Son datos de salud: solo los ve la propia persona.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.watch_stats (
  class_date date not null,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  hr_avg int check (hr_avg between 30 and 250),
  hr_max int check (hr_max between 30 and 250),
  kcal int check (kcal between 0 and 5000),
  minutes int check (minutes between 0 and 600),
  updated_at timestamptz not null default now(),
  primary key (class_date, user_id)
);
alter table public.watch_stats enable row level security;
drop policy if exists ws_own on public.watch_stats;
create policy ws_own on public.watch_stats for all
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member());
grant select, insert, update, delete on public.watch_stats to authenticated;
