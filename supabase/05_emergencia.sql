-- =====================================================================
--  5amClub Cañadas · Paso 5: contactos de emergencia de los miembros.
--  Solo el coach puede verlos y editarlos.
--  Ejecutar una vez en el SQL Editor.
-- =====================================================================
create table if not exists public.emergency_contacts (
  user_id uuid primary key references public.profiles on delete cascade,
  name text,
  phone text,
  updated_at timestamptz not null default now()
);

alter table public.emergency_contacts enable row level security;
drop policy if exists ec_coach on public.emergency_contacts;
create policy ec_coach on public.emergency_contacts for all
  using (public.is_coach()) with check (public.is_coach());

grant select, insert, update, delete on public.emergency_contacts to authenticated;
