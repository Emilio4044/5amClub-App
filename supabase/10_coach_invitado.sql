-- =====================================================================
--  5amClub Cañadas · Paso 10: coach invitado.
--  El coach puede indicar que una clase la da otra persona (ej. Lisa).
--  Los miembros lo ven en Hoy, Agenda, historial y en la imagen de Instagram.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.class_coaches (
  class_date date primary key,
  name text not null check (char_length(name) between 1 and 40),
  updated_at timestamptz not null default now()
);
alter table public.class_coaches enable row level security;
drop policy if exists cc_read on public.class_coaches;
create policy cc_read on public.class_coaches for select using (public.is_member() or public.is_coach());
drop policy if exists cc_coach on public.class_coaches;
create policy cc_coach on public.class_coaches for all using (public.is_coach()) with check (public.is_coach());
grant select, insert, update, delete on public.class_coaches to authenticated;
