-- =====================================================================
--  5amClub Cañadas · Paso 5: contactos de emergencia.
--  Cada miembro llena el suyo en su Perfil; solo él y el coach lo ven.
--  Ejecutar en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.emergency_contacts (
  user_id uuid primary key references public.profiles on delete cascade,
  name text,
  phone text,
  updated_at timestamptz not null default now()
);

alter table public.emergency_contacts enable row level security;
drop policy if exists ec_coach on public.emergency_contacts;
drop policy if exists ec_own on public.emergency_contacts;
create policy ec_coach on public.emergency_contacts for all
  using (public.is_coach()) with check (public.is_coach());
create policy ec_own on public.emergency_contacts for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.emergency_contacts to authenticated;
