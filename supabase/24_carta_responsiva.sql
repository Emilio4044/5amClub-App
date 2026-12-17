-- =====================================================================
--  5amClub Cañadas · Paso 24: carta responsiva y declaración de salud.
--  Cada miembro la llena y firma en la app (firma con el dedo).
--  Datos de salud = sensibles: solo los ve la propia persona y el coach.
--  Una carta firmada no se puede modificar; para cambiarla se firma otra.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.waivers (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  version text not null,
  data jsonb not null,
  signature text not null check (char_length(signature) < 300000),
  signed_name text not null check (char_length(signed_name) between 2 and 80),
  health_consent boolean not null check (health_consent),
  image_ok boolean not null,
  has_yes boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists waivers_user on public.waivers (user_id, created_at desc);
alter table public.waivers enable row level security;
drop policy if exists wv_read on public.waivers;
drop policy if exists wv_ins on public.waivers;
drop policy if exists wv_del on public.waivers;
create policy wv_read on public.waivers for select using (user_id = auth.uid() or public.is_coach());
create policy wv_ins on public.waivers for insert with check (user_id = auth.uid() and public.is_member());
create policy wv_del on public.waivers for delete using (public.is_coach());
grant select, insert, delete on public.waivers to authenticated;
grant usage, select on all sequences in schema public to authenticated;
notify pgrst, 'reload schema';
